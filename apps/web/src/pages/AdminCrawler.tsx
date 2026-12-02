
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,

  Play,
  RefreshCw,
  Server,
  Workflow
} from "lucide-react";
import { api, type JobSource } from "../lib/api";
import { useAuth } from "../context/AuthContext";

type CrawlerData = {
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
};

function Metric({
  label,
  value,
  icon: Icon
}: {
  label: string;
  value: number;
  icon: typeof Activity;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{label}</p>
        <Icon size={19} className="text-blue-600" />
      </div>
      <p className="mt-3 text-3xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

export default function AdminCrawler() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [data, setData] = useState<CrawlerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadStatus = useCallback(async () => {
    setError("");

    try {
      const result = await api.crawlerStatus();
      setData(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load crawler status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();

    const interval = window.setInterval(() => {
      void loadStatus();
    }, 10000);

    return () => window.clearInterval(interval);
  }, [loadStatus]);

  async function runCrawl(source: JobSource) {
    setRunningId(source.id);
    setError("");
    setMessage("");

    try {
      const result = await api.runCrawler(source.id);
      setMessage(
        `${result.data.source} crawl queued successfully. Job ID: ${result.data.jobId}`
      );
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start crawl");
    } finally {
      setRunningId(null);
    }
  }

  const queue = data?.queue ?? {};

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-blue-600">Administration</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Crawler Monitor
          </h1>
          <p className="mt-2 text-slate-500">
            Monitor job ingestion and background crawler activity.
          </p>
        </div>

        <button
          onClick={() => void loadStatus()}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          {message}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          Loading crawler status...
        </div>
      ) : data ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Metric label="Total jobs" value={data.jobs.total_jobs} icon={Server} />
            <Metric label="Active jobs" value={data.jobs.active_jobs} icon={CheckCircle2} />
            <Metric label="Remote jobs" value={data.jobs.remote_jobs} icon={Activity} />
          </section>

          <section>
            <h2 className="mb-4 text-xl font-semibold text-slate-900">
              Queue status
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                ["Waiting", "waiting"],
                ["Running", "active"],
                ["Delayed", "delayed"],
                ["Completed", "completed"],
                ["Failed", "failed"]
              ].map(([label, key]) => (
                <div key={key} className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-sm text-slate-500">{label}</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {queue[key] ?? 0}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 p-5">
              <h2 className="text-xl font-semibold text-slate-900">
                API sources
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Start a manual crawl or check each source's status.
              </p>
            </div>

            <div className="divide-y divide-slate-100">
              {data.sources.map((source) => (
                <div
                  key={source.id}
                  className="flex flex-col justify-between gap-3 p-5 md:flex-row md:items-center"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{source.name}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Last synced: {source.lastSyncedAt
                        ? new Date(source.lastSyncedAt).toLocaleString()
                        : "Never"}
                    </p>
                    <span className="mt-2 inline-block rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                      {source.status}
                    </span>
                  </div>

                  {isAdmin && (
                    <button
                      disabled={source.status === "disabled" || runningId !== null}
                      onClick={() => void runCrawl(source)}
                      className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Play size={15} />
                      {runningId === source.id ? "Queueing..." : "Run crawl"}
                    </button>
                  )}
                </div>
              ))}

              {data.sources.length === 0 && (
                <p className="p-8 text-center text-sm text-slate-500">
                  No API sources configured.
                </p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 p-5">
              <h2 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
                <Workflow size={20} />
                Recent crawl activity
              </h2>
            </div>

            {data.recentCrawls.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No crawl activity yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentCrawls.map((crawl) => (
                  <div key={crawl.id} className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-slate-900">
                          {crawl.action}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {crawl.triggeredBy} · {new Date(crawl.createdAt).toLocaleString()}
                        </p>
                      </div>

                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        crawl.state === "completed"
                          ? "bg-green-100 text-green-700"
                          : crawl.state === "failed"
                            ? "bg-red-100 text-red-700"
                            : "bg-blue-100 text-blue-700"
                      }`}>
                        {crawl.state}
                      </span>
                    </div>

                    {crawl.failedReason && (
                      <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                        {crawl.failedReason}
                      </p>
                    )}

                    {crawl.result !== null && (
                      <pre className="mt-3 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-green-300">
                        {JSON.stringify(crawl.result, null, 2)}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
