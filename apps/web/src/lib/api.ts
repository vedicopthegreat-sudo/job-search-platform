
const API_BASE =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000/api/v1";

export type ApiResult<T> = {
  success: boolean;
  data: T;
  message?: string;
  error?: string | { message?: string; code?: string };
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
  };
};

export type JobFlowUser = {
  id: string;
  email: string;
  role: "admin" | "staff" | "developer";
};

export type JobSource = {
  id: string;
  name: string;
  type: string;
  baseUrl: string;
  status: "active" | "disabled" | "error" | string;
  attributionUrl: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SourcePayload = {
  name: string;
  baseUrl: string;
  attributionUrl?: string;
  config: Record<string, unknown>;
};

export type SourceConfigResult = {
  id: string;
  name: string;
  baseUrl: string;
  attributionUrl: string | null;
  config: Record<string, unknown>;
};

export type SourceTestResult = {
  fetchedRecords: number;
  validJobs: number;
  rejectedRecords: number;
  sampleJobs: Array<Record<string, unknown>>;
};

export async function request<T>(
  path: string,
  options: RequestInit = {},
  auth: "jwt" | "apiKey" | "none" = "jwt"
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (auth === "jwt") {
    const token = sessionStorage.getItem("jobflow_token");

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  if (auth === "apiKey") {
    const key = sessionStorage.getItem("jobflow_api_key");

    if (!key) {
      throw new Error(
        "No API key selected. Generate a key in API Keys and save it before searching jobs."
      );
    }

    headers.set("X-API-Key", key);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
  const message =
    typeof body.error === "string"
      ? body.error
      : body.error?.message ?? `Request failed (${response.status})`;

  const error = new Error(message) as Error & {
    status: number;
    code?: string;
  };

  error.status = response.status;

  if (typeof body.error === "object" && body.error?.code) {
    error.code = body.error.code;
  }

  throw error;
}

  return body as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<ApiResult<{
      token: string;
      user: JobFlowUser;
    }>>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password })
      },
      "none"
    ),

  register: (email: string, password: string) =>
    request<ApiResult<{
      token: string;
      user: JobFlowUser;
    }>>(
      "/auth/register",
      {
        method: "POST",
        body: JSON.stringify({ email, password })
      },
      "none"
    ),

  me: () =>
    request<ApiResult<{ user: JobFlowUser }>>("/auth/me"),

  keys: () => request<ApiResult<any[]>>("/keys"),

  createKey: (payload: {
    name: string;
    rateLimitPerMinute: number;
    expiresInDays?: number;
  }) =>
    request<ApiResult<any>>("/keys", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  revokeKey: (id: string) =>
    request<ApiResult<any>>(`/keys/${id}`, {
      method: "DELETE"
    }),

  jobs: (query: string) =>
    request<ApiResult<any[]>>(
      `/developer/jobs${query ? `?${query}` : ""}`,
      {},
      "apiKey"
    ),

  usage: (days: number) =>
    request<ApiResult<any>>(
      `/developer/usage?days=${days}`,
      {},
      "apiKey"
    ),

 health: async () => {
  const apiOrigin = API_BASE.replace(/\/api\/v1\/?$/, "");
  const response = await fetch(`${apiOrigin}/health`);

  if (!response.ok) {
    throw new Error("Health check failed");
  }

  return response.json();
},

  // Source management: JWT authentication is required.
    // API source management
  sources: () =>
    request<ApiResult<JobSource[]>>("/sources"),

  sourceConfig: (id: string) =>
    request<ApiResult<SourceConfigResult>>(`/sources/${id}/config`),

  testSource: (payload: {
    baseUrl: string;
    config: Record<string, unknown>;
  }) =>
    request<ApiResult<SourceTestResult>>("/sources/test", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  createSource: (payload: SourcePayload) =>
    request<ApiResult<JobSource>>("/sources", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  updateSource: (id: string, payload: Partial<SourcePayload>) =>
    request<ApiResult<JobSource>>(`/sources/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),

  updateSourceStatus: (id: string, status: "active" | "disabled") =>
    request<ApiResult<JobSource>>(`/sources/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    }),

  deleteSource: (id: string) =>
    request<ApiResult<{ id: string }>>(`/sources/${id}`, {
      method: "DELETE"
    }),

  // Crawler management
  crawlerStatus: () =>
    request<ApiResult<{
      jobs: {
        total_jobs: number;
        active_jobs: number;
        remote_jobs: number;
      };
      queue: Record<string, number>;
      sources: JobSource[];
      recentCrawls: Array<{
        id: string;
        action: string;
        sourceId: string | null;
        triggeredBy: string;
        state: string;
        createdAt: string;
        finishedAt: string | null;
        failedReason: string | null;
        result: unknown;
      }>;
    }>>("/crawler/status"),

  runCrawler: (sourceId: string) =>
    request<ApiResult<{
      jobId: string;
      sourceId: string;
      source: string;
      status: string;
    }>>(`/crawler/run/${sourceId}`, {
      method: "POST"
    })
};
