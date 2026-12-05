
import { useEffect, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { api } from "../lib/api";

function PageTitle({ title, description }: { title: string; description: string }) {
  return (
    <header className="mb-7">
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </header>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">{children}</section>;
}

function ErrorMessage({ message }: { message: string }) {
  return <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>;
}

function EmptyMessage({ children }: { children: React.ReactNode }) {
  return <p className="py-8 text-center text-sm text-slate-400">{children}</p>;
}


export function Dashboard() {
  const [health, setHealth] = useState<any>(null);
  const [keys, setKeys] = useState<any[]>([]);
  const [usage, setUsage] = useState<any>(null);
  const [jobs, setJobs] = useState<any>(null);

  const [loading, setLoading] = useState(true);
  const [keyState, setKeyState] = useState<
    "loading" | "none" | "not-selected" | "invalid" | "ready"
  >("loading");

  const [healthError, setHealthError] = useState("");
  const [dataErrors, setDataErrors] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;

    function getHttpStatus(error: unknown): number | undefined {
      if (!error || typeof error !== "object") return undefined;

      const e = error as any;
      const status = e.status ?? e.statusCode ?? e.response?.status;

      if (typeof status === "number") return status;

      const message = String(e.message ?? "");
      const match = message.match(/\b(401|403)\b/);

      return match ? Number(match[1]) : undefined;
    }

    async function load() {
      setLoading(true);

      // Health and API-key management use the backend/JWT independently.
      const [healthResult, keysResult] = await Promise.allSettled([
        fetch("https://job-search-platform-1.onrender.com/health").then((r) => {
          if (!r.ok) throw new Error("Backend health check failed");
          return r.json();
        }),
        api.keys(),
      ]);

      if (!alive) return;

      if (healthResult.status === "fulfilled") {
        setHealth(healthResult.value);
        setHealthError("");
      } else {
        setHealthError("Backend health check failed. Check whether the backend is running.");
      }

      if (keysResult.status === "rejected") {
        setKeyState("none");
        setDataErrors(["Could not load your API key records. Please check your login session."]);
        setLoading(false);
        return;
      }

      const keyRecords = keysResult.value.data ?? [];
      setKeys(keyRecords);

      const activeKeys = keyRecords.filter(
        (key: any) => key.status === "active"
      );

      if (activeKeys.length === 0) {
        setKeyState("none");
        setLoading(false);
        return;
      }

      // The full API key is stored locally when a key is created or selected.
      const selectedKey = sessionStorage.getItem("jobflow_api_key");

      if (!selectedKey?.trim()) {
        setKeyState("not-selected");
        setLoading(false);
        return;
      }

      // Only call developer endpoints when a key has been selected.
      const [usageResult, jobsResult] = await Promise.allSettled([
        api.usage(7),
        api.jobs("limit=1"),
      ]);

      if (!alive) return;

      const results = [usageResult, jobsResult];
      const hasInvalidKey = results.some(
        (result) =>
          result.status === "rejected" &&
          [401, 403].includes(getHttpStatus(result.reason) ?? 0)
      );

      if (hasInvalidKey) {
        setKeyState("invalid");
        sessionStorage.removeItem("jobflow_api_key");
        setLoading(false);
        return;
      }

      const problems: string[] = [];

      if (usageResult.status === "fulfilled") {
        setUsage(usageResult.value.data);
      } else {
        problems.push("Usage analytics");
      }

      if (jobsResult.status === "fulfilled") {
        setJobs(jobsResult.value);
      } else {
        problems.push("Job search");
      }

      setDataErrors(problems);
      setKeyState("ready");
      setLoading(false);
    }

    load();

    return () => {
      alive = false;
    };
  }, []);

  const summary = usage?.summary ?? {};
  const totalJobs = jobs?.pagination?.total;

  const cards = [
    ["Jobs indexed", totalJobs ?? "—"],
    ["API requests (7d)", summary.total_requests ?? "—"],
    ["Active API keys", keys.filter((k) => k.status === "active").length],
    [
      "Average latency",
      summary.average_response_time_ms != null
        ? `${summary.average_response_time_ms} ms`
        : "—",
    ],
  ];

  return (
    <>
      <PageTitle
        title="Dashboard"
        description="A live overview of your JobFlow developer platform."
      />

      {healthError && (
        <div className="mb-5">
          <ErrorMessage message={healthError} />
        </div>
      )}

      {loading ? (
        <Panel>
          <EmptyMessage>Loading your developer dashboard...</EmptyMessage>
        </Panel>
      ) : keyState === "none" ? (
        <Panel>
          <div className="py-8 text-center">
            <div className="text-4xl">🔑</div>
            <h2 className="mt-4 text-xl font-bold text-slate-900">
              Create your first API key
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">
              Your JobFlow account is ready. Create an active developer API
              key to access job search and usage analytics.
            </p>
            <a
              href="/keys"
              className="mt-5 inline-block rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
            >
              Create API key
            </a>
          </div>
        </Panel>
      ) : keyState === "not-selected" ? (
        <Panel>
          <div className="py-8 text-center">
            <div className="text-4xl">🔐</div>
            <h2 className="mt-4 text-xl font-bold text-slate-900">
              Select a developer API key
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">
              You have {keys.filter((k) => k.status === "active").length} active
              API key(s), but no key is selected in this browser. Generate a
              new key or enter an existing key in the API Playground.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <a
                href="/keys"
                className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
              >
                Manage API keys
              </a>
              <a
                href="/playground"
                className="rounded-lg border border-slate-300 px-5 py-3 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Open API Playground
              </a>
            </div>
          </div>
        </Panel>
      ) : keyState === "invalid" ? (
        <Panel>
          <div className="py-8 text-center">
            <div className="text-4xl">⚠️</div>
            <h2 className="mt-4 text-xl font-bold text-slate-900">
              Your selected API key is not valid
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">
              The selected key was rejected by the API. It may have been
              revoked, expired, or become invalid. Select another key or
              generate a replacement.
            </p>
            <a
              href="/keys"
              className="mt-5 inline-block rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
            >
              Manage API keys
            </a>
          </div>
        </Panel>
      ) : (
        <>
          {dataErrors.length > 0 && (
            <div className="mb-5">
              <ErrorMessage
                message={`Could not load: ${dataErrors.join(", ")}. Please try again.`}
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(([label, value]) => (
              <Panel key={String(label)}>
                <p className="text-sm text-slate-500">{label}</p>
                <p className="mt-3 text-3xl font-bold text-slate-900">
                  {value}
                </p>
              </Panel>
            ))}
          </div>

          <div className="mt-6 grid gap-5 xl:grid-cols-3">
            <Panel>
              <h2 className="font-semibold">API activity · 7 days</h2>
              {usage?.daily?.length ? (
                <div className="mt-5 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={usage.daily}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Bar
                        dataKey="requests"
                        fill="#2563eb"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyMessage>
                  No usage data yet. Make API requests to populate this chart.
                </EmptyMessage>
              )}
            </Panel>

            <Panel>
              <h2 className="font-semibold">Service health</h2>
              <div className="mt-5 space-y-4 text-sm">
                {["API", "Database", "Redis"].map((name) => {
                  const value =
                    name === "API"
                      ? health?.services?.api
                      : name === "Database"
                        ? health?.services?.database
                        : "Not separately exposed by health endpoint";

                  const ok =
                    value === "running" ||
                    value === "connected" ||
                    health?.status === "healthy";

                  return (
                    <div
                      key={name}
                      className="flex items-center justify-between gap-3"
                    >
                      <span>{name}</span>
                      <span
                        className={
                          ok ? "text-emerald-600" : "text-slate-500"
                        }
                      >
                        {value ?? "Unknown"}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-5 text-xs text-slate-400">
                Redis status is shown as unknown until the backend health
                endpoint exposes a Redis check.
              </p>
            </Panel>

            <Panel>
              <h2 className="font-semibold">Workspace</h2>
              <p className="mt-3 text-sm text-slate-500">
                Your dashboard uses your JWT for key management and your
                selected developer API key for job and usage endpoints.
              </p>
              <p className="mt-4 text-sm">
                {keys.length} key record(s) ·{" "}
                {jobs?.pagination?.total ?? "—"} matching jobs
              </p>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}


export function ApiKeys() {
  const [keys, setKeys] = useState<any[]>([]);
  const [name, setName] = useState("My JobFlow application");
  const [limit, setLimit] = useState(60);
  const [expires, setExpires] = useState(30);
  const [newKey, setNewKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const result = await api.keys();
      setKeys(result.data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load keys");
    }
  }

  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNewKey("");
    try {
      const result = await api.createKey({
        name,
        rateLimitPerMinute: limit,
        expiresInDays: expires,
      });
      setNewKey(result.data.apiKey);
      sessionStorage.setItem("jobflow_api_key", result.data.apiKey);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create key");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    if (!confirm("Revoke this API key? Applications using it will stop working.")) return;
    try {
      await api.revokeKey(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not revoke key");
    }
  }

  return (
    <>
      <PageTitle title="API Keys" description="Create and revoke credentials for your applications." />
      <Panel>
        <h2 className="font-semibold">Generate an API key</h2>
        <form onSubmit={create} className="mt-4 grid gap-3 md:grid-cols-4">
          <input className="rounded-lg border p-3" value={name} onChange={(e) => setName(e.target.value)} placeholder="Key name" required />
          <input className="rounded-lg border p-3" type="number" min="1" max="600" value={limit} onChange={(e) => setLimit(Number(e.target.value))} aria-label="Requests per minute" />
          <select className="rounded-lg border p-3" value={expires} onChange={(e) => setExpires(Number(e.target.value))}>
            <option value={7}>Expires in 7 days</option>
            <option value={30}>Expires in 30 days</option>
            <option value={90}>Expires in 90 days</option>
            <option value={365}>Expires in 365 days</option>
          </select>
          <button disabled={busy} className="rounded-lg bg-blue-600 p-3 font-semibold text-white disabled:opacity-50">
            {busy ? "Generating..." : "Generate key"}
          </button>
        </form>

        {newKey && (
          <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <p className="font-semibold text-emerald-800">Your new key — copy it now</p>
            <code className="mt-2 block break-all text-sm">{newKey}</code>
            <button onClick={() => navigator.clipboard.writeText(newKey)} className="mt-3 rounded-lg bg-emerald-700 px-4 py-2 text-sm text-white">
              Copy key
            </button>
            <p className="mt-2 text-xs text-emerald-800">The full key is only returned at creation. It cannot be retrieved later.</p>
          </div>
        )}
        {error && <div className="mt-4"><ErrorMessage message={error} /></div>}
      </Panel>

      <Panel>
        <h2 className="font-semibold">Your keys</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-slate-500">
              <tr><th className="p-3">Name</th><th className="p-3">Prefix</th><th className="p-3">Limit/min</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
            </thead>
            <tbody>
              {keys.map((key) => (
                <tr key={key.id} className="border-t">
                  <td className="p-3">{key.name}</td>
                  <td className="p-3 font-mono">{key.keyPrefix}</td>
                  <td className="p-3">{key.rateLimitPerMinute}</td>
                  <td className="p-3">{key.status}</td>
                  <td className="p-3">
                    {key.status === "active" && (
                      <button onClick={() => revoke(key.id)} className="text-red-600 hover:underline">Revoke</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {keys.length === 0 && <EmptyMessage>No API keys found. Generate your first key above.</EmptyMessage>}
        </div>
      </Panel>
    </>
  );
}

export function JobExplorer() {
  const [filters, setFilters] = useState({
    q: "", company: "", location: "", remote: "", employmentType: "",
    minSalary: "", maxSalary: "", publishedAfter: "",
  });
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  async function search(nextPage = 1) {
    setBusy(true);
    setError("");
    setPage(nextPage);
    try {
      const params = new URLSearchParams();
      Object.entries({ ...filters, page: String(nextPage), limit: "20" }).forEach(([k, v]) => {
        if (v !== "") params.set(k, v);
      });
      setResult(await api.jobs(params.toString()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  const fields = [
    ["q", "Keyword", "e.g. TypeScript developer"],
    ["company", "Company", "Company name"],
    ["location", "Location", "e.g. Mumbai"],
    ["minSalary", "Minimum salary", "Minimum"],
    ["maxSalary", "Maximum salary", "Maximum"],
    ["publishedAfter", "Published after", ""],
  ] as const;

  return (
    <>
      <PageTitle title="Job Explorer" description="Search the indexed jobs through your developer API key." />
      <Panel>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(([key, label, placeholder]) => (
            <label key={key} className="text-sm font-medium text-slate-700">
              {label}
              <input
                type={key === "publishedAfter" ? "date" : key.includes("Salary") ? "number" : "text"}
                placeholder={placeholder}
                value={filters[key]}
                onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
                className="mt-1 w-full rounded-lg border p-3 font-normal"
              />
            </label>
          ))}
          <label className="text-sm font-medium text-slate-700">Remote
            <select className="mt-1 w-full rounded-lg border p-3 font-normal" value={filters.remote} onChange={(e) => setFilters({ ...filters, remote: e.target.value })}>
              <option value="">Any</option><option value="true">Remote</option><option value="false">On-site / hybrid</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Employment type
            <select className="mt-1 w-full rounded-lg border p-3 font-normal" value={filters.employmentType} onChange={(e) => setFilters({ ...filters, employmentType: e.target.value })}>
              <option value="">Any</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="internship">Internship</option>
            </select>
          </label>
        </div>
        <button onClick={() => search(1)} disabled={busy} className="mt-4 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50">
          {busy ? "Searching..." : "Search jobs"}
        </button>
        {error && <div className="mt-4"><ErrorMessage message={error} /></div>}
      </Panel>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Search results</h2>
          <span className="text-sm text-slate-500">{result?.pagination?.total ?? 0} jobs found</span>
        </div>
        <div className="mt-4 space-y-3">
          {(result?.data ?? []).map((job: any) => (
            <article key={job.id} className="rounded-lg border p-4">
              <h3 className="font-semibold text-slate-900">{job.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{job.company} · {job.location ?? "Location not specified"}</p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
                {job.employment_type && <span className="rounded-full bg-slate-100 px-2 py-1">{job.employment_type}</span>}
                {job.is_remote && <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">Remote</span>}
                {job.published_at && <span>Published {new Date(job.published_at).toLocaleDateString()}</span>}
              </div>
              {job.description && <p className="mt-3 line-clamp-3 text-sm text-slate-600">{job.description}</p>}
            </article>
          ))}
          {result && result.data?.length === 0 && <EmptyMessage>No jobs matched these filters.</EmptyMessage>}
          {!result && <EmptyMessage>Enter filters and select Search jobs.</EmptyMessage>}
        </div>
        {result?.pagination && (
          <div className="mt-5 flex items-center justify-between">
            <span className="text-sm text-slate-500">Page {page} of {result.pagination.totalPages}</span>
            <div className="flex gap-2">
              <button disabled={page <= 1 || busy} onClick={() => search(page - 1)} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">Previous</button>
              <button disabled={!result.pagination.hasNextPage || busy} onClick={() => search(page + 1)} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </Panel>
    </>
  );
}

export function Analytics() {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.usage(days).then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, [days]);

  return (
    <>
      <PageTitle title="Usage Analytics" description="Request volume, errors and response performance for your selected API key." />
      <div className="mb-5 flex justify-end">
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-lg border bg-white p-2 text-sm">
          <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
        </select>
      </div>
      {error && <ErrorMessage message={error} />}
      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Requests", data.summary.total_requests],
              ["Successful", data.summary.successful_requests],
              ["Failed", data.summary.failed_requests],
              ["Average latency", `${data.summary.average_response_time_ms ?? 0} ms`],
            ].map(([label, value]) => (
              <Panel key={String(label)}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold">{value ?? 0}</p></Panel>
            ))}
          </div>
          <Panel>
            <h2 className="font-semibold">Daily requests and errors</h2>
            <div className="mt-5 h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.daily}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" /><YAxis /><Tooltip />
                  <Bar dataKey="requests" fill="#2563eb" name="Requests" />
                  <Bar dataKey="errors" fill="#dc2626" name="Errors" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel>
            <h2 className="font-semibold">Endpoint breakdown</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="text-slate-500"><th className="p-2">Endpoint</th><th className="p-2">Method</th><th className="p-2">Requests</th><th className="p-2">Avg ms</th><th className="p-2">Errors</th></tr></thead>
                <tbody>{data.endpoints.map((row: any, i: number) => <tr className="border-t" key={i}><td className="p-2">{row.endpoint}</td><td className="p-2">{row.method}</td><td className="p-2">{row.requests}</td><td className="p-2">{row.average_response_time_ms}</td><td className="p-2">{row.errors}</td></tr>)}</tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
      {!data && !error && <Panel><EmptyMessage>Loading analytics…</EmptyMessage></Panel>}
    </>
  );
}

export function Playground() {
  const [endpoint, setEndpoint] = useState("/developer/jobs?limit=10");
  const [method, setMethod] = useState("GET");
  const [key, setKey] = useState(sessionStorage.getItem("jobflow_api_key") ?? "");
  const [body, setBody] = useState("{}");
  const [status, setStatus] = useState<number | null>(null);
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    setStatus(null);
    setResponse("");
    sessionStorage.setItem("jobflow_api_key", key);
    const started = performance.now();

    try {
      const headers: Record<string, string> = { "X-API-Key": key };
      if (method !== "GET") headers["Content-Type"] = "application/json";

      const result = await fetch(
        `${import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000/api/v1"}${endpoint}`,
        {
          method,
          headers,
          ...(method === "GET" ? {} : { body }),
        }
      );

      setStatus(result.status);
      const text = await result.text();
      try { setResponse(JSON.stringify(JSON.parse(text), null, 2)); }
      catch { setResponse(text); }
    } catch (e) {
      setResponse(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
      void (performance.now() - started);
    }
  }

  return (
    <>
      <PageTitle title="API Playground" description="Send requests to your JobFlow API and inspect the actual response." />
      <Panel>
        <label className="block text-sm font-medium">Developer API key
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} className="mt-1 w-full rounded-lg border p-3" placeholder="jf_live_..." />
        </label>
        <div className="mt-4 grid gap-3 md:grid-cols-[130px_1fr]">
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="rounded-lg border p-3">
            <option>GET</option><option>POST</option><option>DELETE</option>
          </select>
          <input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} className="rounded-lg border p-3 font-mono text-sm" placeholder="/developer/jobs?limit=10" />
        </div>
        {method !== "GET" && (
          <label className="mt-4 block text-sm font-medium">JSON body
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} className="mt-1 w-full rounded-lg border p-3 font-mono text-sm" />
          </label>
        )}
        <button disabled={busy || !key || !endpoint.startsWith("/")} onClick={run} className="mt-4 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50">
          {busy ? "Sending..." : "Send request"}
        </button>
      </Panel>
      <Panel>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Response</h2>
          {status !== null && <span className={`rounded-full px-3 py-1 text-sm ${status < 400 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>HTTP {status}</span>}
        </div>
        <pre className="mt-4 max-h-[500px] overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-emerald-300">{response || "No response yet. Send a request to inspect the result."}</pre>
      </Panel>
    </>
  );
}

export function Crawler() {
  const [health, setHealth] = useState<any>(null);
  const [sources, setSources] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("http://localhost:3000/health").then((r) => r.json()),
      api.sources(),
    ]).then(([h, s]) => {
      setHealth(h);
      setSources(s);
    }).catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <PageTitle title="Crawler Monitor" description="Inspect backend health and registered ingestion sources." />
      {error && <ErrorMessage message={error} />}
      <Panel>
        <h2 className="font-semibold">Backend health</h2>
        <pre className="mt-3 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-emerald-300">{JSON.stringify(health, null, 2) || "Loading…"}</pre>
      </Panel>
      <Panel>
        <h2 className="font-semibold">Registered job sources</h2>
        <pre className="mt-3 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-100">{JSON.stringify(sources, null, 2) || "Loading…"}</pre>
        <p className="mt-3 text-xs text-slate-500">
          Crawl history, queue depth, failed jobs and manual crawl controls need dedicated backend endpoints. This screen currently shows the real health and source responses only.
        </p>
      </Panel>
    </>
  );
}

export function Documentation() {
  const base = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000/api/v1";
  const endpoints = [
    ["POST", "/auth/register", "Create a developer account"],
    ["POST", "/auth/login", "Sign in and receive a JWT"],
    ["GET", "/auth/me", "Get the authenticated user"],
    ["POST", "/keys", "Create an API key (JWT)"],
    ["GET", "/keys", "List your API keys (JWT)"],
    ["DELETE", "/keys/:id", "Revoke an API key (JWT)"],
    ["GET", "/developer/jobs", "Search jobs (API key)"],
    ["GET", "/developer/usage", "Read usage analytics (API key)"],
  ];

  return (
    <>
      <PageTitle title="API Documentation" description="JobFlow API endpoints and authentication requirements." />
      <Panel>
        <p className="text-sm text-slate-500">Base URL</p>
        <code className="mt-2 block rounded-lg bg-slate-100 p-3">{base}</code>
        <h2 className="mt-6 font-semibold">Authentication</h2>
        <p className="mt-2 text-sm text-slate-600">Dashboard endpoints use a JWT bearer token. Developer endpoints use the X-API-Key header.</p>
        <h2 className="mt-6 font-semibold">Endpoints</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="text-slate-500"><th className="p-3">Method</th><th className="p-3">Path</th><th className="p-3">Purpose</th></tr></thead>
            <tbody>{endpoints.map(([m, path, description]) => <tr className="border-t" key={path}><td className="p-3"><span className="rounded bg-slate-100 px-2 py-1 font-mono">{m}</span></td><td className="p-3 font-mono">{path}</td><td className="p-3">{description}</td></tr>)}</tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
