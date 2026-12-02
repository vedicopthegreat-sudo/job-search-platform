
import { Hono } from "hono";
import { pool } from "../db/index.js";

export const usageRoutes = new Hono();

usageRoutes.get("/", async (c) => {
  const apiKey = c.get("apiKey");

  const daysParam = Number(c.req.query("days") ?? "7");

  const days = Number.isInteger(daysParam)
    ? Math.min(Math.max(daysParam, 1), 90)
    : 7;

  try {
    // Summary for the current API key.
    // Your database uses latency_ms, not response_time_ms.
    const summary = await pool.query(
      `SELECT
         COUNT(*)::int AS total_requests,
         COUNT(*) FILTER (
           WHERE status_code >= 200 AND status_code < 300
         )::int AS successful_requests,
         COUNT(*) FILTER (
           WHERE status_code >= 400
         )::int AS failed_requests,
         COALESCE(ROUND(AVG(latency_ms)), 0)::int
           AS average_response_time_ms
       FROM api_usage_logs
       WHERE api_key_id = $1
         AND created_at >= NOW() - ($2::int * INTERVAL '1 day')`,
      [apiKey.id, days]
    );

    // Daily request activity.
    const daily = await pool.query(
      `SELECT
         DATE(created_at) AS date,
         COUNT(*)::int AS requests,
         COUNT(*) FILTER (
           WHERE status_code >= 400
         )::int AS errors
       FROM api_usage_logs
       WHERE api_key_id = $1
         AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
       GROUP BY DATE(created_at)
       ORDER BY date`,
      [apiKey.id, days]
    );

    // Endpoint performance.
    // Your database uses http_method and latency_ms.
    const endpoints = await pool.query(
      `SELECT
         endpoint,
         http_method AS method,
         COUNT(*)::int AS requests,
         COALESCE(ROUND(AVG(latency_ms)), 0)::int
           AS average_response_time_ms,
         COUNT(*) FILTER (
           WHERE status_code >= 400
         )::int AS errors
       FROM api_usage_logs
       WHERE api_key_id = $1
         AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
       GROUP BY endpoint, http_method
       ORDER BY requests DESC
       LIMIT 20`,
      [apiKey.id, days]
    );

    return c.json({
      success: true,
      data: {
        periodDays: days,
        summary: summary.rows[0],
        daily: daily.rows,
        endpoints: endpoints.rows,
      },
    });
  } catch (error) {
    console.error("Usage analytics error:", error);

    return c.json(
      {
        success: false,
        error: {
          code: "USAGE_ANALYTICS_FAILED",
          message: "Could not retrieve usage analytics",
        },
      },
      500
    );
  }
});
