
import type { MiddlewareHandler } from "hono";
import { pool } from "../db/index.js";

export const usageAnalyticsMiddleware: MiddlewareHandler = async (
  c,
  next
) => {
  const startedAt = performance.now();

  await next();

  const latencyMs = Math.max(
    0,
    Math.round(performance.now() - startedAt)
  );

  const apiKey = c.get("apiKey");

  if (!apiKey) return;

  const requestIp =
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
    c.req.header("x-real-ip") ??
    null;

  try {
    // Column names match the existing Supabase table.
    await pool.query(
      `INSERT INTO api_usage_logs
        (
          api_key_id,
          endpoint,
          http_method,
          status_code,
          latency_ms,
          request_ip
        )
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        apiKey.id,
        c.req.path,
        c.req.method,
        c.res.status,
        latencyMs,
        requestIp,
      ]
    );
  } catch (error) {
    // Analytics failures should not break the API request.
    console.error("Could not save API usage:", error);
  }
};
