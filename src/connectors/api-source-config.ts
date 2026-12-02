
export type SecretHeaderConfig = {
  name: string;
  envVar: string;
  prefix?: string;
};

export type ApiSourceConfig = {
  request?: {
    method?: "GET";
    headers?: Record<string, string>;
    secretHeaders?: SecretHeaderConfig[];
    timeoutMs?: number;
    maxResponseBytes?: number;
  };

  responsePath: string;

  pagination?: {
    type: "none" | "page";
    pageParam?: string;
    pageSizeParam?: string;
    pageSize?: number;
    startPage?: number;
    maxPages?: number;
    stopWhenEmpty?: boolean;
  };

  fields: {
    title: string;
    company: string;
    location?: string;
    description?: string;
    url?: string;
    publishedAt?: string;
    employmentType?: string;
    experienceLevel?: string;
    salaryMin?: string;
    salaryMax?: string;
    salaryCurrency?: string;
    remote?: string;
  };
};

const ENV_NAME_PATTERN = /^[A-Z][A-Z0-9_]{1,63}$/;

const RESERVED_HEADERS = new Set([
  "host",
  "content-length",
  "cookie",
  "set-cookie",
  "connection",
  "transfer-encoding",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafePath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 300 &&
    /^[a-zA-Z0-9_$.[\]-]+$/.test(value)
  );
}

function validateHeaderName(name: string): boolean {
  return (
    /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name) &&
    !RESERVED_HEADERS.has(name.toLowerCase())
  );
}

export function validateApiSourceConfig(
  input: unknown
): ApiSourceConfig {
  if (!isRecord(input)) {
    throw new Error("Source configuration must be a JSON object.");
  }

  if (!isSafePath(input.responsePath)) {
    throw new Error("A valid response path is required.");
  }

  if (!isRecord(input.fields)) {
    throw new Error("Field mappings are required.");
  }

  const fields = input.fields;

  if (!isSafePath(fields.title) || !isSafePath(fields.company)) {
    throw new Error("Title and company field mappings are required.");
  }

  const optionalFieldNames = [
    "location",
    "description",
    "url",
    "publishedAt",
    "employmentType",
    "experienceLevel",
    "salaryMin",
    "salaryMax",
    "salaryCurrency",
    "remote",
  ] as const;

  for (const name of optionalFieldNames) {
    const value = fields[name];

    if (value !== undefined && value !== "" && !isSafePath(value)) {
      throw new Error(`Invalid field mapping: ${name}`);
    }
  }

  const request = isRecord(input.request) ? input.request : {};
  const method = request.method ?? "GET";

  if (method !== "GET") {
    throw new Error("Only GET requests are currently supported.");
  }

  const timeoutMs = Number(request.timeoutMs ?? 30000);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 60000) {
    throw new Error("timeoutMs must be between 1000 and 60000.");
  }

  const maxResponseBytes = Number(request.maxResponseBytes ?? 5_000_000);
  if (
    !Number.isInteger(maxResponseBytes) ||
    maxResponseBytes < 1024 ||
    maxResponseBytes > 10_000_000
  ) {
    throw new Error("maxResponseBytes must be between 1024 and 10000000.");
  }

  const headersInput = request.headers ?? {};
  if (!isRecord(headersInput)) {
    throw new Error("Request headers must be an object.");
  }

  const headers: Record<string, string> = {};

  for (const [name, value] of Object.entries(headersInput)) {
    if (!validateHeaderName(name)) {
      throw new Error(`Request header is not allowed: ${name}`);
    }

    if (typeof value !== "string" || value.length > 1000) {
      throw new Error(`Invalid value for request header: ${name}`);
    }

    // Secrets must be supplied through secretHeaders, not static headers.
    if (/authorization|api[-_]?key|token|secret/i.test(name)) {
      throw new Error(
        `Sensitive header "${name}" must use an environment variable instead.`
      );
    }

    headers[name] = value;
  }

  const secretHeadersInput = request.secretHeaders ?? [];
  if (!Array.isArray(secretHeadersInput) || secretHeadersInput.length > 10) {
    throw new Error("secretHeaders must be an array with at most 10 entries.");
  }

  const secretHeaders: SecretHeaderConfig[] = secretHeadersInput.map(
    (item, index) => {
      if (!isRecord(item)) {
        throw new Error(`Invalid secret header at position ${index + 1}.`);
      }

      const name = item.name;
      const envVar = item.envVar;
      const prefix = item.prefix ?? "";

      if (
        typeof name !== "string" ||
        !validateHeaderName(name) ||
        typeof envVar !== "string" ||
        !ENV_NAME_PATTERN.test(envVar) ||
        typeof prefix !== "string" ||
        prefix.length > 100
      ) {
        throw new Error(`Invalid secret header at position ${index + 1}.`);
      }

      return { name, envVar, prefix };
    }
  );

  const paginationInput = input.pagination;
  let pagination: ApiSourceConfig["pagination"] = { type: "none" };

  if (paginationInput !== undefined) {
    if (!isRecord(paginationInput)) {
      throw new Error("Pagination configuration must be an object.");
    }

    const type = paginationInput.type;

    if (type !== "none" && type !== "page") {
      throw new Error("Pagination type must be none or page.");
    }

    if (type === "page") {
      const pageParam = paginationInput.pageParam ?? "page";
      const pageSizeParam = paginationInput.pageSizeParam ?? "limit";
      const pageSize = Number(paginationInput.pageSize ?? 100);
      const startPage = Number(paginationInput.startPage ?? 1);
      const maxPages = Number(paginationInput.maxPages ?? 3);

      if (
        typeof pageParam !== "string" ||
        !/^[a-zA-Z0-9_.-]{1,80}$/.test(pageParam) ||
        typeof pageSizeParam !== "string" ||
        !/^[a-zA-Z0-9_.-]{1,80}$/.test(pageSizeParam)
      ) {
        throw new Error("Invalid pagination parameter names.");
      }

      if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
        throw new Error("pageSize must be between 1 and 100.");
      }

      if (!Number.isInteger(startPage) || startPage < 0) {
        throw new Error("startPage must be zero or greater.");
      }

      if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 10) {
        throw new Error("maxPages must be between 1 and 10.");
      }

      pagination = {
        type: "page",
        pageParam,
        pageSizeParam,
        pageSize,
        startPage,
        maxPages,
        stopWhenEmpty: paginationInput.stopWhenEmpty !== false,
      };
    } else {
      pagination = { type: "none" };
    }
  }

  return {
    request: {
      method: "GET",
      headers,
      secretHeaders,
      timeoutMs,
      maxResponseBytes,
    },
    responsePath: input.responsePath,
    pagination,
    fields: {
      title: fields.title,
      company: fields.company,
      ...Object.fromEntries(
        optionalFieldNames
          .filter((name) => typeof fields[name] === "string" && fields[name] !== "")
          .map((name) => [name, fields[name]])
      ),
    },
  };
}
