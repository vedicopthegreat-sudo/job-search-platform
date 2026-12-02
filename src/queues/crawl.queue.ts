
import "dotenv/config";
import { Queue } from "bullmq";
import { Redis } from "ioredis";

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  throw new Error("REDIS_URL is missing from your .env file");
}

export type CrawlJobData =
  | {
      action: "crawl-source";
      sourceId: string;
      triggeredBy: "manual" | "schedule";
    }
  | {
      action: "crawl-enabled-sources";
      triggeredBy: "schedule";
    };

export interface CrawlJobResult {
  source: string;
  sourceId?: string;
  fetched: number;
  inserted: number;
  skipped: number;
  queued?: number;
}

export function createBullMQConnection() {
  return new Redis(redisUrl!, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });
}

export const crawlQueue = new Queue<
  CrawlJobData,
  CrawlJobResult,
  string
>("jobflow-crawls", {
  connection: createBullMQConnection(),
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 60000,
    },
    removeOnComplete: 100,
    removeOnFail: 200,
  },
});
