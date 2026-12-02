import "dotenv/config";
import { Worker } from "bullmq";

import {
  crawlQueue,
  createBullMQConnection,
  type CrawlJobData,
  type CrawlJobResult
} from "../queues/crawl.queue.js";

import { pool } from "../db/index.js";

import { validateApiSourceConfig } from "../connectors/api-source-config.js";
import { fetchConfiguredApi } from "../connectors/universal-api.js";
import { normalizeApiJobs } from "../services/api-normalizer.js";

import {
  ingestNormalizedJobs,
  updateSourceCrawlStatus
} from "../services/job-ingestion.js";

const workerConnection = createBullMQConnection();

const SIX_HOURS = 6 * 60 * 60 * 1000;

type SourceRow = {
  id: string;
  name: string;
  type: string;
  base_url: string;
  attribution_url: string | null;
  status: string;
  config: unknown;
};

async function crawlSource(sourceId: string): Promise<CrawlJobResult> {
  const sourceResult = await pool.query<SourceRow>(
    `SELECT
       id,
       name,
       type,
       base_url,
       attribution_url,
       status,
       config
     FROM sources
     WHERE id = $1
     LIMIT 1`,
    [sourceId]
  );

  const source = sourceResult.rows[0];

  if (!source) {
    throw new Error(`Source ${sourceId} was not found.`);
  }

  if (source.status === "disabled") {
    throw new Error(`Source ${source.name} is disabled.`);
  }

  if (source.type !== "api") {
    throw new Error(`Source ${source.name} is not an API source.`);
  }

  console.log(`Starting crawl for ${source.name}...`);

  try {
    const config = validateApiSourceConfig(source.config);

    const records = await fetchConfiguredApi(
      source.base_url,
      config
    );

    console.log(
      `Fetched ${records.length} records from ${source.name}.`
    );

    const normalizedJobs = normalizeApiJobs(records, config);

    const ingestion = await ingestNormalizedJobs(
      {
        id: source.id,
        name: source.name,
        attributionUrl: source.attribution_url
      },
      normalizedJobs
    );

    const invalidRecords = records.length - normalizedJobs.length;

    const result: CrawlJobResult = {
      source: source.name,
      sourceId: source.id,
      fetched: records.length,
      inserted: ingestion.inserted,
      skipped: ingestion.skipped + invalidRecords
    };

    await updateSourceCrawlStatus(source.id, "active");

    console.log(`Crawl completed for ${source.name}:`, result);

    return result;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);

    try {
      await updateSourceCrawlStatus(
        source.id,
        "error",
        message
      );
    } catch (statusError) {
      console.error(
        `Could not update status for ${source.name}:`,
        statusError
      );
    }

    throw error;
  }
}

const worker = new Worker<
  CrawlJobData,
  CrawlJobResult,
  string
>(
  "jobflow-crawls",
  async (job) => {
    // Scheduled dispatcher: enqueue a crawl for every enabled API source.
    if (job.data.action === "crawl-enabled-sources") {
      const result = await pool.query<{ id: string }>(
        `SELECT id
         FROM sources
         WHERE status IN ('active', 'error')
           AND type = 'api'
         ORDER BY created_at ASC`
      );

      let queued = 0;

      for (const source of result.rows) {
        const bucket = Math.floor(Date.now() / SIX_HOURS);

        await crawlQueue.add(
          "crawl-source",
          {
            action: "crawl-source",
            sourceId: source.id,
            triggeredBy: "schedule"
          },
          {
            jobId: `scheduled-${source.id}-${bucket}`
          }
        );

        queued++;
      }

      console.log(`Scheduled ${queued} API source crawl(s).`);

      return {
        source: "JobFlow Scheduler",
        fetched: 0,
        inserted: 0,
        skipped: 0,
        queued
      };
    }

    console.log(
      `Starting crawl job ${job.id} for source ${job.data.sourceId}`
    );

    return crawlSource(job.data.sourceId);
  },
  {
    connection: workerConnection,
    concurrency: 1
  }
);

worker.on("completed", (job, result) => {
  console.log(`Crawl job ${job.id} completed:`, result);
});

worker.on("failed", (job, error) => {
  console.error(
    `Crawl job ${job?.id ?? "unknown"} failed:`,
    error.message
  );
});

worker.on("error", (error) => {
  console.error("BullMQ worker error:", error);
});

async function startWorker() {
  // Remove the old Jobicy-specific repeat scheduler if it still exists.
  try {
    await crawlQueue.removeJobScheduler("jobicy-every-six-hours");
  } catch (error) {
    console.warn(
      "Could not remove old Jobicy scheduler:",
      error instanceof Error ? error.message : error
    );
  }

  await crawlQueue.upsertJobScheduler(
    "jobflow-every-six-hours",
    {
      every: SIX_HOURS
    },
    {
      name: "crawl-enabled-sources",
      data: {
        action: "crawl-enabled-sources",
        triggeredBy: "schedule"
      }
    }
  );

  console.log("JobFlow automatic crawling: every 6 hours.");
  console.log("All enabled API sources will be checked.");
  console.log("JobFlow crawl worker is running.");
}

async function shutdown() {
  console.log("Stopping JobFlow crawl worker...");

  await worker.close();
  await crawlQueue.close();
  await workerConnection.quit();
  await pool.end();

  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown();
});

process.on("SIGTERM", () => {
  void shutdown();
});

startWorker().catch((error) => {
  console.error("Could not start crawl worker:", error);
  process.exit(1);
});