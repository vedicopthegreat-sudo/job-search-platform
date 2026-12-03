
import type { MiddlewareHandler } from "hono";
import { redis } from "../lib/redis.js";

const RATE_LIMIT_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("TTL", KEYS[1])
return { count, ttl }
`;

export const rateLimitMiddleware: MiddlewareHandler = async (c, next) => {
  const apiKey = c.get("apiKey");

  if (!apiKey) {
    return c.json(
      { success: false, error: "API key context is missing" },
      401
    );
  }

  try {
    const redisStartedAt = performance.now();

    const currentMinute = Math.floor(Date.now() / 60_000);
    const redisKey = `jobflow:rate-limit:${apiKey.id}:${currentMinute}`;

    const result = await redis.eval(
      RATE_LIMIT_SCRIPT,
      1,
      redisKey,
      "70"
    ) as [number, number];

    const redisDurationMs = Math.round(
      performance.now() - redisStartedAt
    );

    console.log(
      `[REDIS-PERFORMANCE] rate_limit=${redisDurationMs}ms`
    );

    const requestCount = Number(result[0]);
    const ttl = Math.max(Number(result[1]), 0);
    const limit = apiKey.rateLimitPerMinute;

    c.header("X-RateLimit-Limit", String(limit));
    c.header(
      "X-RateLimit-Remaining",
      String(Math.max(limit - requestCount, 0))
    );
    c.header(
      "X-RateLimit-Reset",
      String(Math.floor(Date.now() / 1000) + ttl)
    );

    if (requestCount > limit) {
      c.header("Retry-After", String(ttl));

      return c.json(
        {
          success: false,
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "You have exceeded your API request limit.",
            limit,
            retryAfterSeconds: ttl,
          },
        },
        429
      );
    }

    await next();
  } catch (error) {
    console.error("Rate limiter error:", error);

    return c.json(
      {
        success: false,
        error: {
          code: "RATE_LIMIT_SERVICE_UNAVAILABLE",
          message: "The API rate-limit service is temporarily unavailable.",
        },
      },
      503
    );
  }
};
