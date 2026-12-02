import type { ApiSourceConfig } from "../connectors/api-source-config.js";

export type NormalizedJob = {
  title: string;
  company: string;
  location: string | null;
  description: string | null;
  url: string | null;
  publishedAt: Date | null;
  employmentType: string | null;
  experienceLevel: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  isRemote: boolean;
};

/**
 * Reads a nested property using dot notation.
 */
function readPath(item: unknown, path?: string): unknown {
  if (!path) {
    return undefined;
  }

  const parts = path.replace(/\[(\d+)\]/g, ".$1").split(".");

  let current: unknown = item;

  for (const part of parts) {
    if (!part) {
      continue;
    }

    if (current === null || current === undefined) {
      return undefined;
    }

    if (Array.isArray(current)) {
      const index = Number(part);

      if (!Number.isInteger(index)) {
        return undefined;
      }

      current = current[index];
    } else if (typeof current === "object") {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }

  return current;
}

/**
 * Converts a value into a string.
 */
function toText(value: unknown): string | null {
  if (typeof value === "string") {
    const result = value.trim();

    return result.length > 0 ? result : null;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (Array.isArray(value)) {
    const values = value
      .map(toText)
      .filter((item): item is string => item !== null);

    return values.length > 0 ? values.join(", ") : null;
  }

  return null;
}

/**
 * Converts a value into a number.
 */
function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const cleaned = value.replace(/[^0-9.-]/g, "");

    if (!cleaned) {
      return null;
    }

    const parsed = Number(cleaned);

    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

/**
 * Converts a value into a valid Date.
 */
function toDate(value: unknown): Date | null {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Converts common API values into a boolean.
 */
function toBoolean(value: unknown): boolean {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return value === 1;
  }

  if (typeof value === "string") {
    return /^(true|yes|1|remote|work from home)$/i.test(
      value.trim()
    );
  }

  return false;
}

/**
 * Converts one API record into the JobFlow job format.
 */
export function normalizeApiJob(
  item: unknown,
  config: ApiSourceConfig
): NormalizedJob | null {
  const fields = config.fields;

  const title = toText(readPath(item, fields.title));
  const company = toText(readPath(item, fields.company));

  // A job must have both a title and a company.
  if (!title || !company) {
    return null;
  }

  return {
    title,
    company,
    location: toText(readPath(item, fields.location)),
    description: toText(readPath(item, fields.description)),
    url: toText(readPath(item, fields.url)),
    publishedAt: toDate(readPath(item, fields.publishedAt)),
    employmentType: toText(
      readPath(item, fields.employmentType)
    ),
    experienceLevel: toText(
      readPath(item, fields.experienceLevel)
    ),
    salaryMin: toNumber(readPath(item, fields.salaryMin)),
    salaryMax: toNumber(readPath(item, fields.salaryMax)),
    salaryCurrency: toText(
      readPath(item, fields.salaryCurrency)
    ),
    isRemote: toBoolean(readPath(item, fields.remote)),
  };
}

/**
 * Converts multiple API records into normalized JobFlow jobs.
 */
export function normalizeApiJobs(
  records: unknown[],
  config: ApiSourceConfig
): NormalizedJob[] {
  const normalized: NormalizedJob[] = [];

  for (const record of records) {
    const job = normalizeApiJob(record, config);

    if (job) {
      normalized.push(job);
    }
  }

  return normalized;
}