import { Hono } from "hono";
import { z } from "zod";

import { authMiddleware } from "../middleware/auth.js";
import { requireRole } from "../middleware/require-role.js";
import { pool } from "../db/index.js";
import { crawlQueue } from "../queues/crawl.queue.js";
import { validateApiSourceConfig } from "../connectors/api-source-config.js";


export const crawlerRoutes = new Hono();

crawlerRoutes.use("*", authMiddleware);

// Admin and staff can view crawler status.
crawlerRoutes.get(
  "/status",
  requireRole("admin", "staff"),
  async (c) => {
    try {
      const [
        jobCounts,
        queueCounts,
        sourceResult,
        recentJobs
      ] = await Promise.all([
        pool.query(`
          SELECT
            COUNT(*)::int AS total_jobs,
            COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_jobs,
            COUNT(*) FILTER (WHERE is_remote = TRUE)::int AS remote_jobs
          FROM jobs
        `),

        crawlQueue.getJobCounts(
          "waiting",
          "active",
          "delayed",
          "completed",
          "failed"
        ),

        pool.query(`
          SELECT
            id,
            name,
            type,
            status,
            base_url,
            last_synced_at
          FROM sources
          ORDER BY name
        `),

        crawlQueue.getJobs(
          ["active", "waiting", "delayed", "completed", "failed"],
          0,
          9,
          true
        )
      ]);

      const recentCrawls = await Promise.all(
        recentJobs.sort((a, b) => b.timestamp - a.timestamp)
  .slice(0, 20)
        .map(async (job) => ({
          id: job.id,
          action: job.data.action,
          sourceId:
            job.data.action === "crawl-source"
              ? job.data.sourceId
              : null,
          triggeredBy: job.data.triggeredBy,
          state: await job.getState(),
          createdAt: new Date(job.timestamp).toISOString(),
          finishedAt: job.finishedOn
            ? new Date(job.finishedOn).toISOString()
            : null,
          failedReason: job.failedReason || null,
          result: job.returnvalue || null
        }))
      );

      return c.json({
        success: true,
        data: {
          jobs: jobCounts.rows[0],
          queue: queueCounts,
          sources: sourceResult.rows,
          recentCrawls
        }
      });
    } catch (error) {
      console.error("Crawler status error:", error);

      return c.json({
        success: false,
        error: {
          code: "CRAWLER_STATUS_ERROR",
          message: "Could not retrieve crawler status"
        }
      }, 500);
    }
  }
);

// Only admins can manually trigger a crawl.
crawlerRoutes.post(
  "/run/:sourceId",
  requireRole("admin"),
  async (c) => {
    const sourceId = c.req.param("sourceId");

    if (!z.string().uuid().safeParse(sourceId).success) {
      return c.json({
        success: false,
        error: {
          code: "INVALID_SOURCE_ID",
          message: "Invalid source ID"
        }
      }, 400);
    }

    try {
      const sourceResult = await pool.query<{
        id: string;
        name: string;
        status: string;
        type: string;
        config: unknown;
      }>(
        `SELECT id, name, status, type, config
         FROM sources
         WHERE id = $1
         LIMIT 1`,
        [sourceId]
      );

      const source = sourceResult.rows[0];

      if (!source) {
        return c.json({
          success: false,
          error: {
            code: "SOURCE_NOT_FOUND",
            message: "Source was not found"
          }
        }, 404);
      }

      if (source.status === "disabled") {
        return c.json({
          success: false,
          error: {
            code: "SOURCE_DISABLED",
            message: "Enable this source before starting a crawl"
          }
        }, 409);
      }

      if (source.type !== "api") {
        return c.json({
          success: false,
          error: {
            code: "UNSUPPORTED_SOURCE_TYPE",
            message: "Only API sources can be crawled"
          }
        }, 422);
      }

      // Validate the saved configuration before queueing the job.
      try {
        validateApiSourceConfig(source.config);
      } catch (error) {
        return c.json({
          success: false,
          error: {
            code: "INVALID_SOURCE_CONFIG",
            message: error instanceof Error
              ? error.message
              : "Source configuration is invalid"
          }
        }, 422);
      }

      const job = await crawlQueue.add(
        "crawl-source",
        {
          action: "crawl-source",
          sourceId,
          triggeredBy: "manual"
        },
        {
          jobId: `manual-${sourceId}-${Date.now()}`
        }
      );

      return c.json({
        success: true,
        message: `${source.name} crawl added to the background queue`,
        data: {
          jobId: job.id,
          sourceId,
          source: source.name,
          status: "queued"
        }
      }, 202);
    } catch (error) {
      console.error("Could not queue manual crawl:", error);

      return c.json({
        success: false,
        error: {
          code: "CRAWL_QUEUE_ERROR",
          message: "Could not start a crawler job"
        }
      }, 500);
    }
  }
);