import { createHash } from "node:crypto";
import { pool } from "../db/index.js";
import type { NormalizedJob } from "./api-normalizer.js";

function cleanHtml(value: string): string {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function safeJobUrl(value: string | null): string | null {
  if (!value) return null;

  try {
    const url = new URL(value);

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

function makeContentHash(sourceId: string, job: NormalizedJob): string {
  const identity = [
    sourceId,
    job.url ?? "",
    job.company,
    job.title,
    job.location ?? ""
  ]
    .join("|")
    .toLowerCase();

  return createHash("sha256").update(identity).digest("hex");
}

export async function ingestNormalizedJobs(
  source: {
    id: string;
    name: string;
    attributionUrl?: string | null;
  },
  jobs: NormalizedJob[]
) {
  let inserted = 0;
  let skipped = 0;

  for (const job of jobs) {
    if (!job.title.trim() || !job.company.trim()) {
      skipped++;
      continue;
    }

    const contentHash = makeContentHash(source.id, job);
    const originalDescription = job.description ?? "";
    const sourceUrl = safeJobUrl(job.url);

    const descriptionParts = [
      cleanHtml(originalDescription),
      `Source: ${source.name}`,
      sourceUrl ? `Original listing: ${sourceUrl}` : null
    ].filter(Boolean);

    const description = descriptionParts.join("\n\n");

    const existing = await pool.query(
      `SELECT id
       FROM jobs
       WHERE content_hash = $1
       LIMIT 1`,
      [contentHash]
    );

    if (existing.rowCount && existing.rowCount > 0) {
      skipped++;
      continue;
    }

    const salaryCurrency =
      job.salaryCurrency &&
      /^[A-Z]{3}$/i.test(job.salaryCurrency.trim())
        ? job.salaryCurrency.trim().toUpperCase()
        : null;

    const result = await pool.query(
      `INSERT INTO jobs (
        source_id,
        source_url,
        apply_url,
        title,
        company,
        location,
        description,
        original_description,
        employment_type,
        experience_level,
        is_remote,
        salary_min,
        salary_max,
        salary_currency,
        published_at,
        content_hash,
        is_active,
        created_at,
        updated_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9,
        $10, $11, $12, $13, $14, $15, $16,
        TRUE, NOW(), NOW()
      )`,
      [
        source.id,
        source.attributionUrl ?? null,
        sourceUrl,
        job.title.trim(),
        job.company.trim(),
        job.location,
        description,
        originalDescription,
        job.employmentType,
        job.experienceLevel,
        job.isRemote,
        job.salaryMin,
        job.salaryMax,
        salaryCurrency,
        job.publishedAt,
        contentHash
      ]
    );

    if (result.rowCount && result.rowCount > 0) {
      inserted++;
    } else {
      skipped++;
    }
  }

  return { inserted, skipped };
}

export async function updateSourceCrawlStatus(
  sourceId: string,
  status: "active" | "error",
  errorMessage?: string
) {
  await pool.query(
    `UPDATE sources
     SET
       status = $2,
       config = COALESCE(config, '{}'::jsonb) ||
         jsonb_build_object('lastError', $3::text),
       last_synced_at = CASE
         WHEN $2 = 'active' THEN NOW()
         ELSE last_synced_at
       END,
       updated_at = NOW()
     WHERE id = $1`,
    [sourceId, status, errorMessage ?? null]
  );
}