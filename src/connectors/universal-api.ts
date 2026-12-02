import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { ApiSourceConfig } from "./api-source-config.js";

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);

  if (
    parts.length !== 4 ||
    parts.some((part) => part < 0 || part > 255)
  ) {
    return true;
  }

  const [a, b] = parts;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && parts[2] === 100) ||
    (a === 203 && b === 0 && parts[2] === 113)
  );
}

function isPrivateIPv6(ip: string): boolean {
  const value = ip.toLowerCase();

  return (
    value === "::" ||
    value === "::1" ||
    value.startsWith("fc") ||
    value.startsWith("fd") ||
    value.startsWith("fe8") ||
    value.startsWith("fe9") ||
    value.startsWith("fea") ||
    value.startsWith("feb") ||
    value.startsWith("ff") ||
    value.startsWith("::ffff:")
  );
}

function isPublicIP(ip: string): boolean {
  const version = isIP(ip);

  if (version === 4) {
    return !isPrivateIPv4(ip);
  }

  if (version === 6) {
    return !isPrivateIPv6(ip);
  }

  return false;
}

/**
 * Checks the hostname and its DNS answers before making an outbound request.
 * Redirects are disabled to prevent redirects to internal addresses.
 */
async function validatePublicHttpsUrl(rawUrl: string): Promise<URL> {
  let url: URL;

  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("The API URL is invalid.");
  }

  if (url.protocol !== "https:") {
    throw new Error("API endpoints must use HTTPS.");
  }

  if (url.username || url.password) {
    throw new Error("Credentials must not be included in the API URL.");
  }

  const hostname = url.hostname.toLowerCase();

  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname === "metadata.google.internal"
  ) {
    throw new Error("This API hostname is not allowed.");
  }

  const ipVersion = isIP(hostname);

  // Handle URLs containing an IP address directly.
  if (ipVersion !== 0) {
    if (!isPublicIP(hostname)) {
      throw new Error(
        "Private or reserved IP addresses are not allowed."
      );
    }

    return url;
  }

  // Resolve the hostname and check every returned IP address.
 let addresses: Array<{ address: string; family: number }>;

try {
  addresses = await lookup(hostname, {
    all: true,
    verbatim: true,
  });
} catch {
  throw new Error("The API hostname could not be resolved.");
}

if (
  addresses.length === 0 ||
  addresses.some((entry) => !isPublicIP(entry.address))
) {
  throw new Error(
    "The API hostname resolves to a private or reserved IP."
  );
}

  return url;
}

/**
 * Reads a nested property using dot notation.
 *
 * Example:
 * MatchedObjectDescriptor.PositionTitle
 */
function getValueAtPath(value: unknown, path: string): unknown {
  const parts = path.replace(/\[(\d+)\]/g, ".$1").split(".");

  let current: unknown = value;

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
      continue;
    }

    if (typeof current !== "object") {
      return undefined;
    }

    current = (current as Record<string, unknown>)[part];
  }

  return current;
}

/**
 * Builds request headers.
 *
 * Secret values are loaded from process.env on the backend.
 * Only environment-variable names are stored in the database.
 */
function buildRequestHeaders(config: ApiSourceConfig): Headers {
  const headers = new Headers({
    Accept: "application/json",
    "User-Agent": "JobFlow-Crawler/1.0",
  });

  // Add ordinary, non-secret headers.
  for (const [name, value] of Object.entries(
    config.request?.headers ?? {}
  )) {
    headers.set(name, value);
  }

  // Resolve secret headers from backend environment variables.
  for (const secret of config.request?.secretHeaders ?? []) {
    const secretValue = process.env[secret.envVar];

    if (!secretValue) {
      throw new Error(
        `Required environment variable "${secret.envVar}" is not configured on the server.`
      );
    }

    headers.set(
      secret.name,
      `${secret.prefix ?? ""}${secretValue}`
    );
  }

  return headers;
}

/**
 * Fetches one page from an API.
 */
async function fetchOnePage(
  url: URL,
  config: ApiSourceConfig
): Promise<unknown> {
  const safeUrl = await validatePublicHttpsUrl(url.toString());

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, config.request?.timeoutMs ?? 30000);

  try {
    const response = await fetch(safeUrl, {
      method: "GET",
      headers: buildRequestHeaders(config),
      signal: controller.signal,
      redirect: "error",
    });

    if (!response.ok) {
      throw new Error(`API returned HTTP ${response.status}.`);
    }

    const contentType = response.headers.get("content-type") ?? "";

    if (!contentType.toLowerCase().includes("json")) {
      throw new Error("The API did not return a JSON response.");
    }

    const declaredSize = Number(
      response.headers.get("content-length") ?? 0
    );

    const maxBytes = config.request?.maxResponseBytes ?? 5_000_000;

    if (declaredSize > maxBytes) {
      throw new Error(
        "The API response exceeds the configured size limit."
      );
    }

    const responseText = await response.text();

    if (Buffer.byteLength(responseText, "utf8") > maxBytes) {
      throw new Error(
        "The API response exceeds the configured size limit."
      );
    }

    try {
      return JSON.parse(responseText) as unknown;
    } catch {
      throw new Error("The API returned invalid JSON.");
    }
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Fetches jobs from any configured JSON API.
 *
 * Supports:
 * - GET requests
 * - Environment-variable authentication headers
 * - Nested JSON response paths
 * - Page-based pagination
 */
export async function fetchConfiguredApi(
  baseUrl: string,
  config: ApiSourceConfig
): Promise<unknown[]> {
  const initialUrl = await validatePublicHttpsUrl(baseUrl);

  const pagination = config.pagination ?? {
    type: "none" as const,
  };

  const allRecords: unknown[] = [];

  const pageCount =
    pagination.type === "page"
      ? pagination.maxPages ?? 3
      : 1;

  for (let index = 0; index < pageCount; index += 1) {
    const pageUrl = new URL(initialUrl);

    if (pagination.type === "page") {
      const pageNumber =
        (pagination.startPage ?? 1) + index;

      pageUrl.searchParams.set(
        pagination.pageParam ?? "page",
        String(pageNumber)
      );

      pageUrl.searchParams.set(
        pagination.pageSizeParam ?? "limit",
        String(pagination.pageSize ?? 100)
      );
    }

    const payload = await fetchOnePage(pageUrl, config);

    const records = getValueAtPath(
      payload,
      config.responsePath
    );

    if (!Array.isArray(records)) {
      if (index === 0) {
        throw new Error(
          `The response path "${config.responsePath}" did not resolve to an array.`
        );
      }

      break;
    }

    if (records.length === 0) {
      if (
        pagination.type === "page" &&
        pagination.stopWhenEmpty !== false
      ) {
        break;
      }
    }

    allRecords.push(...records);

    // Stop when the API returns fewer records than the requested page size.
    if (
      pagination.type === "page" &&
      pagination.stopWhenEmpty !== false &&
      records.length < (pagination.pageSize ?? 100)
    ) {
      break;
    }
  }

  return allRecords;
}