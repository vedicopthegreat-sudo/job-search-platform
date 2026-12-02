
import { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  CircleAlert,
  Pencil,
  Play,
 
  RefreshCw,
  Save,
  Trash2,
  X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, type JobSource, type SourceTestResult } from "../lib/api";

const JOBICY_CONFIG = {
  request: {
    method: "GET",
    headers: {
      Accept: "application/json"
    },
    timeoutMs: 30000,
    maxResponseBytes: 5000000
  },
  responsePath: "jobs",
  pagination: {
    type: "none"
  },
  fields: {
    title: "jobTitle",
    company: "companyName",
    location: "jobGeo",
    description: "jobDescription",
    url: "url",
    publishedAt: "pubDate",
    employmentType: "jobType",
    experienceLevel: "jobLevel",
    salaryMin: "salaryMin",
    salaryMax: "salaryMax",
    salaryCurrency: "salaryCurrency"
  }
};

const EMPTY_CONFIG = {
  request: {
    method: "GET",
    headers: {
      Accept: "application/json"
    },
    timeoutMs: 30000,
    maxResponseBytes: 5000000
  },
  responsePath: "data",
  pagination: {
    type: "none"
  },
  fields: {
    title: "title",
    company: "company"
  }
};

export default function AdminSources() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [sources, setSources] = useState<JobSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [testResult, setTestResult] = useState<SourceTestResult | null>(null);

  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [attributionUrl, setAttributionUrl] = useState("");
  const [configText, setConfigText] = useState(
    JSON.stringify(EMPTY_CONFIG, null, 2)
  );

  async function loadSources() {
    setLoading(true);
    setError("");

    try {
      const result = await api.sources();
      setSources(result.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load sources");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSources();
  }, []);

  function resetForm() {
    setEditingId(null);
    setName("");
    setBaseUrl("");
    setAttributionUrl("");
    setConfigText(JSON.stringify(EMPTY_CONFIG, null, 2));
    setTestResult(null);
    setMessage("");
    setError("");
  }

  function parseConfig(): Record<string, unknown> {
    const parsed: unknown = JSON.parse(configText);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      throw new Error("Configuration must be a JSON object.");
    }

    return parsed as Record<string, unknown>;
  }

  async function editSource(source: JobSource) {
    setError("");
    setMessage("");
    setTestResult(null);

    try {
      const result = await api.sourceConfig(source.id);

      setEditingId(source.id);
      setName(result.data.name);
      setBaseUrl(result.data.baseUrl);
      setAttributionUrl(result.data.attributionUrl ?? "");
      setConfigText(JSON.stringify(result.data.config, null, 2));

      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load configuration");
    }
  }

  async function testConfiguration() {
    setError("");
    setMessage("");
    setTestResult(null);

    try {
      const config = parseConfig();

      if (!baseUrl.trim()) {
        throw new Error("Enter the API endpoint before testing.");
      }

      setTesting(true);

      const result = await api.testSource({
        baseUrl: baseUrl.trim(),
        config
      });

      setTestResult(result.data);
      setMessage("API test completed successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "API test failed");
    } finally {
      setTesting(false);
    }
  }

  async function saveSource() {
    setError("");
    setMessage("");
    setTestResult(null);

    try {
      if (name.trim().length < 2) {
        throw new Error("Source name must contain at least 2 characters.");
      }

      if (!baseUrl.trim()) {
        throw new Error("API endpoint is required.");
      }

      const config = parseConfig();

      setSaving(true);

      const payload = {
        name: name.trim(),
        baseUrl: baseUrl.trim(),
        attributionUrl: attributionUrl.trim(),
        config
      };

      if (editingId) {
        await api.updateSource(editingId, payload);
        setMessage("Source updated successfully.");
      } else {
        await api.createSource(payload);
        setMessage("Source created successfully.");
      }

      resetForm();
      setMessage(editingId ? "Source updated successfully." : "Source created successfully.");
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save source");
    } finally {
      setSaving(false);
    }
  }

  async function toggleSource(source: JobSource) {
    setError("");
    setMessage("");

    try {
      const nextStatus = source.status === "active" ? "disabled" : "active";

      await api.updateSourceStatus(source.id, nextStatus);
      setMessage(`${source.name} is now ${nextStatus}.`);
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update source");
    }
  }

  async function removeSource(source: JobSource) {
    const confirmed = window.confirm(
      `Delete "${source.name}"? This cannot be undone.`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      await api.deleteSource(source.id);
      setMessage("Source deleted.");
      if (editingId === source.id) resetForm();
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete source");
    }
  }

  function loadJobicyExample() {
    setName("Jobicy");
    setBaseUrl("https://jobicy.com/api/jobs?count=100");
    setAttributionUrl("https://jobicy.com/");
    setConfigText(JSON.stringify(JOBICY_CONFIG, null, 2));
    setTestResult(null);
    setMessage("Jobicy example configuration loaded. Test it before saving.");
    setError("");
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-blue-600">Administration</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            API Sources
          </h1>
          <p className="mt-2 text-slate-500">
            Configure external job APIs and manage crawler data sources.
          </p>
        </div>

        <button
          onClick={() => void loadSources()}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <CircleAlert size={18} />
          {error}
        </div>
      )}

      {isAdmin && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                {editingId ? "Edit API source" : "Add API source"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Configure a REST API using its endpoint and JSON field mappings.
              </p>
            </div>

            <button
              onClick={loadJobicyExample}
              className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
            >
              Load Jobicy example
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm font-medium text-slate-700">
              Source name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Example: Jobicy"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500"
              />
            </label>

            <label className="space-y-1 text-sm font-medium text-slate-700">
              API endpoint (HTTPS)
              <input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="https://example.com/api/jobs"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500"
              />
            </label>

            <label className="space-y-1 text-sm font-medium text-slate-700 md:col-span-2">
              Attribution website (optional)
              <input
                value={attributionUrl}
                onChange={(event) => setAttributionUrl(event.target.value)}
                placeholder="https://example.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500"
              />
            </label>
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <label className="text-sm font-semibold text-slate-700">
                API configuration (JSON)
              </label>
              <span className="text-xs text-slate-500">
                GET requests currently supported
              </span>
            </div>

            <textarea
              value={configText}
              onChange={(event) => setConfigText(event.target.value)}
              spellCheck={false}
              rows={22}
              className="w-full rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-6 text-green-300 outline-none focus:border-blue-500"
            />

            <p className="mt-2 text-xs text-slate-500">
              For secret headers, use <code>secretHeaders</code> with an
              environment-variable name. Never paste the actual API key here.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              onClick={() => void testConfiguration()}
              disabled={testing || saving}
              className="flex items-center gap-2 rounded-lg border border-blue-200 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
            >
              <Play size={16} />
              {testing ? "Testing API..." : "Test API"}
            </button>

            <button
              onClick={() => void saveSource()}
              disabled={saving || testing}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save size={16} />
              {saving ? "Saving..." : editingId ? "Save changes" : "Save source"}
            </button>

            <button
              onClick={resetForm}
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              <X size={16} />
              Clear
            </button>
          </div>

          {testResult && (
            <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-5">
              <h3 className="font-semibold text-green-900">
                API test results
              </h3>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-white p-4">
                  <p className="text-xs text-slate-500">Fetched records</p>
                  <p className="mt-1 text-2xl font-bold">
                    {testResult.fetchedRecords}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-4">
                  <p className="text-xs text-slate-500">Valid jobs</p>
                  <p className="mt-1 text-2xl font-bold text-green-700">
                    {testResult.validJobs}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-4">
                  <p className="text-xs text-slate-500">Rejected records</p>
                  <p className="mt-1 text-2xl font-bold text-red-600">
                    {testResult.rejectedRecords}
                  </p>
                </div>
              </div>

              <h4 className="mb-2 mt-5 text-sm font-semibold text-slate-700">
                Normalized job preview
              </h4>
              <pre className="max-h-80 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-green-300">
                {JSON.stringify(testResult.sampleJobs, null, 2)}
              </pre>
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 p-6">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Configured sources
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {sources.length} source{sources.length === 1 ? "" : "s"} registered
            </p>
          </div>
          <Activity className="text-slate-400" />
        </div>

        {loading ? (
          <div className="p-10 text-center text-slate-500">
            Loading sources...
          </div>
        ) : sources.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium text-slate-700">No API sources yet</p>
            <p className="mt-1 text-sm text-slate-500">
              Add your first source using the form above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sources.map((source) => (
              <div
                key={source.id}
                className="flex flex-col justify-between gap-4 p-5 md:flex-row md:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-900">
                      {source.name}
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        source.status === "active"
                          ? "bg-green-100 text-green-700"
                          : source.status === "disabled"
                            ? "bg-slate-100 text-slate-600"
                            : "bg-red-100 text-red-700"
                      }`}
                    >
                      {source.status}
                    </span>
                  </div>

                  <p className="mt-1 break-all text-sm text-slate-500">
                    {source.baseUrl}
                  </p>

                  <p className="mt-2 text-xs text-slate-400">
                    Last synced:{" "}
                    {source.lastSyncedAt
                      ? new Date(source.lastSyncedAt).toLocaleString()
                      : "Never"}
                  </p>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => void editSource(source)}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
                    >
                      <Pencil size={14} />
                      Edit
                    </button>

                    <button
                      onClick={() => void toggleSource(source)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
                    >
                      {source.status === "active" ? "Disable" : "Enable"}
                    </button>

                    <button
                      onClick={() => void removeSource(source)}
                      className="flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                    >
                      <Trash2 size={14} />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
