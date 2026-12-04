
import type { MiddlewareHandler } from "hono";
import { eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { apiKeys, appUsers } from "../db/schema.js";
import { hashApiKey } from "../services/api-key.js";
import { redis } from "../lib/redis.js";

const AUTH_CACHE_TTL_SECONDS = 30;
const AUTH_CACHE_PREFIX = "jobflow:api-key-auth:";

type AuthRecord = {
  id: string;
  userId: string;
  status: string;
  rateLimitPerMinute: number;
  expiresAt: string | null;
  userActive: boolean;
};

function isValidCachedRecord(value: unknown): value is AuthRecord {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    typeof record.id === "string" &&
    typeof record.userId === "string" &&
    typeof record.status === "string" &&
    typeof record.rateLimitPerMinute === "number" &&
    Number.isFinite(record.rateLimitPerMinute) &&
    (record.expiresAt === null ||
      (typeof record.expiresAt === "string" &&
        !Number.isNaN(Date.parse(record.expiresAt)))) &&
    typeof record.userActive === "boolean"
  );
}

function isRecordAuthorized(record: AuthRecord): boolean {
  return (
    record.status === "active" &&
    record.userActive &&
    (record.expiresAt === null ||
      Date.parse(record.expiresAt) > Date.now())
  );
}

export const apiKeyAuth: MiddlewareHandler = async (c, next) => {
  const apiKey = c.req.header("X-API-Key");

  if (!apiKey) {
    return c.json(
      {
        success: false,
        error: {
          code: "API_KEY_REQUIRED",
          message: "Provide your API key using the X-API-Key header",
        },
      },
      401
    );
  }

  if (!apiKey.startsWith("jf_live_")) {
    return c.json(
      {
        success: false,
        error: {
          code: "INVALID_API_KEY",
          message: "Invalid API key",
        },
      },
      401
    );
  }

  try {
    const authStartedAt = performance.now();

    // Hash the API key. Never store the raw key in Redis.
    const keyHash = hashApiKey(apiKey);
    const cacheKey = `${AUTH_CACHE_PREFIX}${keyHash}`;

    let record: AuthRecord | null = null;
    let cacheAvailable = true;

    // Try Redis first.
    const cacheStartedAt = performance.now();

    try {
      const cachedValue = await redis.get(cacheKey);

      if (cachedValue) {
        const parsedValue: unknown = JSON.parse(cachedValue);

        if (isValidCachedRecord(parsedValue)) {
          record = parsedValue;
          console.log("[AUTH-PERFORMANCE] cache=hit");
        } else {
          console.warn("[AUTH-PERFORMANCE] invalid_cache_entry");

          await redis.del(cacheKey);
        }
      }

      if (!cachedValue || !record) {
        console.log("[AUTH-PERFORMANCE] cache=miss");
      }
    } catch (error) {
      cacheAvailable = false;

      console.error(
        "[AUTH-PERFORMANCE] cache=unavailable",
        error instanceof Error ? error.message : error
      );
    }

    const cacheDurationMs = Math.round(
      performance.now() - cacheStartedAt
    );

    console.log(
      `[AUTH-PERFORMANCE] cache_lookup=${cacheDurationMs}ms`
    );

    // If Redis misses or is unavailable, query the database.
    if (!record) {
      const databaseStartedAt = performance.now();

      const [databaseRecord] = await db
        .select({
          id: apiKeys.id,
          userId: apiKeys.userId,
          status: apiKeys.status,
          rateLimitPerMinute: apiKeys.rateLimitPerMinute,
          expiresAt: apiKeys.expiresAt,
          userActive: appUsers.isActive,
        })
        .from(apiKeys)
        .innerJoin(appUsers, eq(apiKeys.userId, appUsers.id))
        .where(eq(apiKeys.keyHash, keyHash))
        .limit(1);

      const databaseDurationMs = Math.round(
        performance.now() - databaseStartedAt
      );

      console.log(
        `[AUTH-PERFORMANCE] database_lookup=${databaseDurationMs}ms`
      );

      if (databaseRecord) {
        record = {
          id: databaseRecord.id,
          userId: databaseRecord.userId,
          status: databaseRecord.status,
          rateLimitPerMinute: databaseRecord.rateLimitPerMinute,
          expiresAt: databaseRecord.expiresAt
            ? databaseRecord.expiresAt.toISOString()
            : null,
          userActive: databaseRecord.userActive,
        };

        // Cache authorized records for 30 seconds.
        // A Redis write failure must not block authentication.
        if (cacheAvailable && isRecordAuthorized(record)) {
          try {
            await redis.set(
              cacheKey,
              JSON.stringify(record),
              "EX",
              AUTH_CACHE_TTL_SECONDS
            );
          } catch (error) {
            console.error(
              "Could not save API key authentication cache:",
              error instanceof Error ? error.message : error
            );
          }
        }
      } else {
        record = null;
      }
    }

    // Validate the record on both cache hits and database lookups.
    if (!record || !isRecordAuthorized(record)) {
      return c.json(
        {
          success: false,
          error: {
            code: "INVALID_API_KEY",
            message: "API key is invalid, expired or revoked",
          },
        },
        401
      );
    }

    const authDurationMs = Math.round(
      performance.now() - authStartedAt
    );

    console.log(
      `[AUTH-PERFORMANCE] total=${authDurationMs}ms`
    );

    c.set("apiKey", {
      id: record.id,
      userId: record.userId,
      rateLimitPerMinute: record.rateLimitPerMinute,
    });

    await next();
  } catch (error) {
    console.error("API key authentication error:", error);

    return c.json(
      {
        success: false,
        error: {
          code: "API_KEY_AUTH_ERROR",
          message: "Unable to authenticate API key",
        },
      },
      500
    );
  }
};
