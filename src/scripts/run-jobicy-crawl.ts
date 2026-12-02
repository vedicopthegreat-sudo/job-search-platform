
import "dotenv/config";

import { fetchConfiguredApi } from "../connectors/universal-api.js";
import { validateApiSourceConfig } from "../connectors/api-source-config.js";
import { normalizeApiJobs } from "../services/api-normalizer.js";

import {
  ingestNormalizedJobs,
  updateSourceCrawlStatus
} from "../services/job-ingestion.js";

import { pool } from "../db/index.js";

async function run() {
  console.log("Starting Jobicy crawl...");

  let sourceId: string | null = null;

  try {
    const sourceResult = await pool.query(
      `SELECT id, name, base_url, attribution_url, config, status, type
       FROM sources
       WHERE name = 'Jobicy'
       LIMIT 1`
    );

    const source = sourceResult.rows[0];

    if (!source) {
      throw new Error("Jobicy source was not found in the database.");
    }

    sourceId = source.id;

    if (source.status === "disabled") {
      throw new Error("Jobicy source is disabled.");
    }

    if (source.type !== "api") {
      throw new Error("Jobicy is not configured as an API source.");
    }

    const config = validateApiSourceConfig(source.config);

    const records = await fetchConfiguredApi(
      source.base_url,
      config
    );

    console.log(`Fetched ${records.length} records from Jobicy.`);

    const normalizedJobs = normalizeApiJobs(records, config);

    const result = await ingestNormalizedJobs(
      {
        id: source.id,
        name: source.name,
        attributionUrl: source.attribution_url
      },
      normalizedJobs
    );

    await updateSourceCrawlStatus(source.id, "active");

    console.log("Jobicy crawl completed.");
    console.log({
      fetched: records.length,
      validJobs: normalizedJobs.length,
      inserted: result.inserted,
      skipped: result.skipped + records.length - normalizedJobs.length
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);

    console.error("Jobicy crawl failed:", message);

    if (sourceId) {
      await updateSourceCrawlStatus(
        sourceId,
        "error",
        message
      ).catch((statusError) => {
        console.error("Could not update source status:", statusError);
      });
    }

    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void run();
