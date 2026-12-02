
import { useState } from "react";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000/api/v1";

const DEVELOPER_BASE = `${API_BASE}/developer`;

const jobParameters = [
  ["q", "string", "Search job title, company, and description.", "No", "React developer"],
  ["company", "string", "Partial company name match.", "No", "Google"],
  ["location", "string", "Partial location match.", "No", "India"],
  ["remote", "boolean", "Filter remote jobs (true or false).", "No", "true"],
  ["employmentType", "string", "Filter by employment type.", "No", "full-time"],
  ["experienceLevel", "string", "Filter by experience level.", "No", "senior"],
  ["minSalary", "number", "Minimum salary filter.", "No", "50000"],
  ["maxSalary", "number", "Maximum salary filter.", "No", "120000"],
  ["publishedAfter", "date", "Jobs published on or after YYYY-MM-DD.", "No", "2026-01-01"],
  ["page", "integer", "Page number. Default: 1. Minimum: 1.", "No", "1"],
  ["limit", "integer", "Results per page. Default: 20. Maximum: 100.", "No", "20"],
  ["sortBy", "string", "newest, oldest, salary_high, salary_low. Default: newest.", "No", "newest"],
];

const errorCodes = [
  ["400", "INVALID_SEARCH_PARAMETERS", "One or more search parameters are invalid."],
  ["400", "INVALID_SALARY_RANGE", "minSalary cannot be greater than maxSalary."],
  ["401", "API_KEY_REQUIRED", "The X-API-Key header is missing."],
  ["401", "INVALID_API_KEY", "The API key is invalid, expired, or revoked."],
  ["500", "API_KEY_AUTH_ERROR", "The API could not authenticate the key."],
  ["500", "JOB_SEARCH_FAILED", "The job search operation failed."],
  ["500", "USAGE_ANALYTICS_FAILED", "Usage analytics could not be retrieved."],
  ["429", "RATE_LIMIT_EXCEEDED", "The API key exceeded its per-minute request limit."],
  ["503", "RATE_LIMIT_SERVICE_UNAVAILABLE", "The Redis rate-limit service is unavailable."],
];

function SectionTitle({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-5">
      <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
        {eyebrow}
      </p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
        {title}
      </h2>
      {description && (
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
          {description}
        </p>
      )}
    </div>
  );
}

function CodeExample({
  title,
  code,
  language = "text",
}: {
  title: string;
  code: string;
  language?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      alert("Could not copy automatically. Please select and copy the code.");
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-white">{title}</p>
          <p className="text-xs text-slate-500">{language}</p>
        </div>
        <button
          type="button"
          onClick={copyCode}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
        >
          {copied ? "Copied!" : "Copy code"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-6 text-emerald-300 sm:text-sm">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MethodBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex rounded-md bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700">
      {children}
    </span>
  );
}

export function Documentation() {
  const [activeSection, setActiveSection] = useState("overview");

  const navigation = [
    { id: "overview", label: "Overview" },
    { id: "authentication", label: "Authentication" },
    { id: "quickstart", label: "Quick start" },
    { id: "jobs", label: "Search jobs" },
    { id: "usage", label: "Usage analytics" },
    { id: "responses", label: "Response format" },
    { id: "pagination", label: "Pagination" },
    { id: "rate-limits", label: "Rate limits" },
    { id: "errors", label: "Error codes" },
    { id: "examples", label: "Code examples" },
  ];

  function navigateTo(id: string) {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  const jobsCurl = `curl.exe -G "${DEVELOPER_BASE}/jobs" -H "X-API-Key: jf_live_YOUR_API_KEY" --data-urlencode "q=engineer" --data-urlencode "location=India" --data-urlencode "remote=true" --data-urlencode "page=1" --data-urlencode "limit=20" --data-urlencode "sortBy=newest"`;

  const jobsPowerShell = `$apiKey = Read-Host "Enter your JobFlow API key"

$headers = @{
    "X-API-Key" = $apiKey.Trim()
}

$response = Invoke-RestMethod \`
    -Uri "${DEVELOPER_BASE}/jobs?q=engineer&location=India&remote=true&page=1&limit=20&sortBy=newest" \`
    -Method GET \`
    -Headers $headers

$response.data | Format-Table title, company, location, experience_level`;

  const usageCurl = `curl.exe "${DEVELOPER_BASE}/usage?days=7" -H "X-API-Key: jf_live_YOUR_API_KEY"`;

  const usagePowerShell = `$apiKey = Read-Host "Enter your JobFlow API key"

$headers = @{
    "X-API-Key" = $apiKey.Trim()
}

$response = Invoke-RestMethod \`
    -Uri "${DEVELOPER_BASE}/usage?days=7" \`
    -Method GET \`
    -Headers $headers

$response.data.summary | Format-List
$response.data.daily | Format-Table`;

  const jobsResponse = `{
  "success": true,
  "data": [
    {
      "id": "example-job-id",
      "title": "Senior Backend Engineer",
      "company": "Example Company",
      "location": "India",
      "description": "Example job description",
      "employment_type": "full-time",
      "experience_level": "Senior",
      "is_remote": true,
      "salary_min": 80000,
      "salary_max": 120000,
      "salary_currency": "USD",
      "published_at": "2026-11-20T10:00:00.000Z",
      "expires_at": null,
      "apply_url": "https://example.com/apply",
      "source_url": "https://example.com/job",
      "source_id": "example-source-id",
      "source_name": "Example Source"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5,
    "hasNextPage": true
  },
  "appliedFilters": {
    "q": "engineer",
    "company": null,
    "location": "India",
    "remote": "true",
    "employmentType": null,
    "experienceLevel": null,
    "minSalary": null,
    "maxSalary": null,
    "publishedAfter": null,
    "sortBy": "newest"
  }
}`;

  const usageResponse = `{
  "success": true,
  "data": {
    "periodDays": 7,
    "summary": {
      "total_requests": 120,
      "successful_requests": 112,
      "failed_requests": 8,
      "average_response_time_ms": 145
    },
    "daily": [
      {
        "date": "2026-11-25",
        "requests": 25,
        "errors": 2
      }
    ],
    "endpoints": [
      {
        "endpoint": "/developer/jobs",
        "method": "GET",
        "requests": 100,
        "average_response_time_ms": 130,
        "errors": 5
      }
    ]
  }
}`;

  const authError = `{
  "success": false,
  "error": {
    "code": "API_KEY_REQUIRED",
    "message": "Provide your API key using the X-API-Key header"
  }
}`;

  const rateLimitError = `{
  "success": false,
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "You have exceeded your API request limit.",
    "limit": 60,
    "retryAfterSeconds": 42
  }
}`;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-8 rounded-2xl bg-slate-950 p-6 text-white sm:p-9">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-blue-500/20 px-3 py-1 text-xs font-semibold text-blue-300">
            DEVELOPER RESOURCES
          </span>
          <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
            API v1
          </span>
        </div>
        <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">
          JobFlow API Documentation
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base">
          Integrate job search and developer usage analytics into your
          applications using the JobFlow REST API.
        </p>
        <div className="mt-7 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-700 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">API base URL</p>
            <code className="mt-2 block break-all text-sm text-emerald-300">
              {API_BASE}
            </code>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Authentication</p>
            <p className="mt-2 text-sm font-semibold text-white">
              X-API-Key header
            </p>
          </div>
        </div>
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="mb-3 px-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Documentation
            </p>
            <nav className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
              {navigation.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`rounded-lg px-3 py-2.5 text-left text-sm transition ${
                    activeSection === item.id
                      ? "bg-blue-50 font-semibold text-blue-700"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>
        </aside>

        <main className="min-w-0 space-y-12">
          <section id="overview" className="scroll-mt-6">
            <SectionTitle
              eyebrow="Introduction"
              title="Overview"
              description="JobFlow provides authenticated REST endpoints for searching indexed jobs and retrieving API usage analytics."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900">Job Search</h3>
                  <MethodBadge>GET</MethodBadge>
                </div>
                <code className="mt-4 block break-all text-sm text-blue-700">
                  /developer/jobs
                </code>
                <p className="mt-3 text-sm leading-6 text-slate-500">
                  Search jobs using keywords, location, company, salary,
                  experience level, remote status, and sorting.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900">Usage Analytics</h3>
                  <MethodBadge>GET</MethodBadge>
                </div>
                <code className="mt-4 block break-all text-sm text-blue-700">
                  /developer/usage
                </code>
                <p className="mt-3 text-sm leading-6 text-slate-500">
                  Review request totals, success and failure counts, daily
                  activity, and endpoint performance.
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
              <strong>Local development:</strong> The default base URL points
              to localhost. When deploying JobFlow, configure
              VITE_API_BASE_URL to your production API base URL.
            </div>
          </section>

          <section id="authentication" className="scroll-mt-6">
            <SectionTitle
              eyebrow="Security"
              title="Authentication"
              description="Every developer endpoint requires a valid, active JobFlow API key."
            />
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold text-slate-900">API key header</h3>
              <p className="mt-2 text-sm text-slate-500">
                Include your key in the X-API-Key HTTP header on every request.
              </p>
              <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-950 p-4 text-sm text-emerald-300">
{`X-API-Key: jf_live_YOUR_API_KEY`}
              </pre>
              <div className="mt-5 space-y-3 text-sm text-slate-600">
                <p>1. Open the JobFlow API Keys page.</p>
                <p>2. Generate a new API key.</p>
                <p>3. Copy the full key when it is displayed.</p>
                <p>4. Store it securely in your application environment.</p>
                <p>5. Send it using the X-API-Key header.</p>
              </div>
              <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                Never publish your API key in frontend source code, public
                repositories, browser URLs, or screenshots. If a key is
                exposed, revoke it and create another one.
              </div>
            </div>
          </section>

          <section id="quickstart" className="scroll-mt-6">
            <SectionTitle
              eyebrow="Getting started"
              title="Quick start"
              description="Make your first authenticated job search request."
            />
            <div className="space-y-4">
              <CodeExample
                title="PowerShell"
                language="Windows PowerShell"
                code={`$apiKey = Read-Host "Enter your JobFlow API key"

$headers = @{
    "X-API-Key" = $apiKey.Trim()
}

Invoke-RestMethod \`
    -Uri "${DEVELOPER_BASE}/jobs?limit=5" \`
    -Method GET \`
    -Headers $headers`}
              />
              <CodeExample
                title="cURL"
                language="Windows curl.exe"
                code={`curl.exe "${DEVELOPER_BASE}/jobs?limit=5" -H "X-API-Key: jf_live_YOUR_API_KEY"`}
              />
            </div>
            <p className="mt-4 text-sm text-slate-500">
              Replace the example key with your own active API key. Do not
              send your actual key to anyone.
            </p>
          </section>

          <section id="jobs" className="scroll-mt-6">
            <SectionTitle
              eyebrow="Endpoint reference"
              title="Search jobs"
              description="Returns active, non-expired jobs matching your search filters. Results include source and application link information when available."
            />
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center gap-3">
                <MethodBadge>GET</MethodBadge>
                <code className="break-all text-sm font-semibold text-slate-800">
                  /developer/jobs
                </code>
              </div>
              <p className="mt-4 text-sm text-slate-500">
                Full URL:
              </p>
              <code className="mt-2 block break-all rounded-lg bg-slate-100 p-3 text-xs text-slate-700">
                {DEVELOPER_BASE}/jobs
              </code>
              <div className="mt-5 overflow-x-auto">
                <h3 className="mb-3 font-semibold text-slate-900">
                  Query parameters
                </h3>
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="p-3">Parameter</th>
                      <th className="p-3">Type</th>
                      <th className="p-3">Description</th>
                      <th className="p-3">Required</th>
                      <th className="p-3">Example</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobParameters.map((row) => (
                      <tr key={row[0]} className="border-t border-slate-100">
                        <td className="p-3 font-mono font-semibold text-blue-700">
                          {row[0]}
                        </td>
                        <td className="p-3 text-slate-600">{row[1]}</td>
                        <td className="p-3 text-slate-600">{row[2]}</td>
                        <td className="p-3 text-slate-600">{row[3]}</td>
                        <td className="p-3 font-mono text-xs text-slate-500">
                          {row[4]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-5 rounded-lg bg-blue-50 p-4 text-sm leading-6 text-blue-900">
                <strong>Search behavior:</strong> Keyword, company, location,
                and experience filters use case-insensitive partial matching.
                The remote filter accepts only true or false. Salary values
                are compared with the available salary range. Jobs without
                salary information are excluded when salary filters are used.
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <CodeExample
                title="Search jobs with cURL"
                language="Windows curl.exe"
                code={jobsCurl}
              />
              <CodeExample
                title="Search jobs with PowerShell"
                language="Windows PowerShell"
                code={jobsPowerShell}
              />
            </div>
          </section>

          <section id="usage" className="scroll-mt-6">
            <SectionTitle
              eyebrow="Endpoint reference"
              title="Usage analytics"
              description="Returns usage statistics for the API key used in the request."
            />
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center gap-3">
                <MethodBadge>GET</MethodBadge>
                <code className="break-all text-sm font-semibold text-slate-800">
                  /developer/usage
                </code>
              </div>
              <code className="mt-4 block break-all rounded-lg bg-slate-100 p-3 text-xs text-slate-700">
                {DEVELOPER_BASE}/usage
              </code>
              <h3 className="mt-5 font-semibold text-slate-900">
                Query parameters
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="p-3">Parameter</th>
                      <th className="p-3">Type</th>
                      <th className="p-3">Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t">
                      <td className="p-3 font-mono text-blue-700">days</td>
                      <td className="p-3">Integer</td>
                      <td className="p-3 text-slate-600">
                        Analytics period from 1 to 90 days. Default: 7.
                        Invalid or non-integer values fall back to 7.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <h3 className="mt-5 font-semibold text-slate-900">
                Returned analytics
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
                <li>total_requests: total recorded requests</li>
                <li>successful_requests: HTTP responses from 200 to 299</li>
                <li>failed_requests: HTTP responses with status 400 or higher</li>
                <li>average_response_time_ms: average recorded latency</li>
                <li>daily: request and error counts grouped by date</li>
                <li>endpoints: request count, method, latency, and errors per endpoint</li>
              </ul>
            </div>
            <div className="mt-5 space-y-4">
              <CodeExample
                title="Usage analytics with cURL"
                language="Windows curl.exe"
                code={usageCurl}
              />
              <CodeExample
                title="Usage analytics with PowerShell"
                language="Windows PowerShell"
                code={usagePowerShell}
              />
            </div>
          </section>

          <section id="responses" className="scroll-mt-6">
            <SectionTitle
              eyebrow="Data format"
              title="Response format"
              description="Successful requests return JSON with success set to true."
            />
            <div className="space-y-4">
              <CodeExample
                title="Job search response"
                language="JSON example"
                code={jobsResponse}
              />
              <CodeExample
                title="Usage analytics response"
                language="JSON example"
                code={usageResponse}
              />
            </div>
            <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold text-slate-900">
                Job response fields
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[500px] text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="p-3">Field</th>
                      <th className="p-3">Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["id", "Job record identifier."],
                      ["title", "Job title."],
                      ["company", "Company name."],
                      ["location", "Job location."],
                      ["description", "Job description."],
                      ["employment_type", "Employment type."],
                      ["experience_level", "Experience level."],
                      ["is_remote", "Remote job indicator."],
                      ["salary_min / salary_max", "Salary range, when available."],
                      ["salary_currency", "Salary currency."],
                      ["published_at / expires_at", "Publication and expiration timestamps."],
                      ["apply_url", "Original application link."],
                      ["source_url", "Original source listing URL."],
                      ["source_id / source_name", "JobFlow source identifiers and name."],
                    ].map(([field, description]) => (
                      <tr key={field} className="border-t">
                        <td className="p-3 font-mono text-xs text-blue-700">
                          {field}
                        </td>
                        <td className="p-3 text-slate-600">{description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500">
                Some job fields can be null when the source does not provide
                that information. The response example uses illustrative data,
                not a guaranteed live result.
              </p>
            </div>
          </section>

          <section id="pagination" className="scroll-mt-6">
            <SectionTitle
              eyebrow="Result navigation"
              title="Pagination and sorting"
              description="Use page and limit to navigate through matching jobs."
            />
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <CodeExample
                title="Request page 2"
                language="URL"
                code={`${DEVELOPER_BASE}/jobs?page=2&limit=20&sortBy=newest`}
              />
              <h3 className="mt-5 font-semibold text-slate-900">
                Pagination response fields
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li><code>page</code> — current page.</li>
                <li><code>limit</code> — requested page size.</li>
                <li><code>total</code> — total matching jobs.</li>
                <li><code>totalPages</code> — number of pages.</li>
                <li><code>hasNextPage</code> — whether another page exists.</li>
              </ul>
              <h3 className="mt-5 font-semibold text-slate-900">
                Sorting options
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr><th className="p-3">Value</th><th className="p-3">Behavior</th></tr>
                  </thead>
                  <tbody>
                    <tr className="border-t"><td className="p-3 font-mono">newest</td><td className="p-3">Newest published first.</td></tr>
                    <tr className="border-t"><td className="p-3 font-mono">oldest</td><td className="p-3">Oldest published first.</td></tr>
                    <tr className="border-t"><td className="p-3 font-mono">salary_high</td><td className="p-3">Highest available salary first.</td></tr>
                    <tr className="border-t"><td className="p-3 font-mono">salary_low</td><td className="p-3">Lowest available salary first.</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section id="rate-limits" className="scroll-mt-6">
            <SectionTitle
              eyebrow="Traffic management"
              title="Rate limits"
              description="JobFlow enforces a separate per-minute request counter for each API key."
            />
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm leading-6 text-slate-600">
                Your API key has a configured requests-per-minute limit.
                The rate limiter uses a one-minute time bucket. When the
                request count exceeds the configured limit, the API returns
                HTTP 429.
              </p>
              <h3 className="mt-5 font-semibold text-slate-900">
                Response headers
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr><th className="p-3">Header</th><th className="p-3">Meaning</th></tr>
                  </thead>
                  <tbody>
                    <tr className="border-t"><td className="p-3 font-mono text-xs">X-RateLimit-Limit</td><td className="p-3">Configured request limit per minute.</td></tr>
                    <tr className="border-t"><td className="p-3 font-mono text-xs">X-RateLimit-Remaining</td><td className="p-3">Remaining requests in the current bucket, minimum zero.</td></tr>
                    <tr className="border-t"><td className="p-3 font-mono text-xs">X-RateLimit-Reset</td><td className="p-3">Reset time as a Unix timestamp in seconds.</td></tr>
                    <tr className="border-t"><td className="p-3 font-mono text-xs">Retry-After</td><td className="p-3">Seconds to wait after a 429 response.</td></tr>
                  </tbody>
                </table>
              </div>
              <div className="mt-5">
                <CodeExample
                  title="Rate limit exceeded"
                  language="JSON example"
                  code={rateLimitError}
                />
              </div>
              <p className="mt-4 text-sm text-slate-500">
                Read the limit from your response headers. The number shown
                in the example error is illustrative and is not a universal
                JobFlow limit.
              </p>
            </div>
          </section>

          <section id="errors" className="scroll-mt-6">
            <SectionTitle
              eyebrow="Troubleshooting"
              title="Error codes"
              description="The following codes are defined in the developer API authentication, job search, usage, and rate-limit handlers."
            />
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-3">HTTP</th>
                    <th className="p-3">Error code</th>
                    <th className="p-3">Meaning</th>
                  </tr>
                </thead>
                <tbody>
                  {errorCodes.map(([status, code, description]) => (
                    <tr key={code} className="border-t border-slate-100">
                      <td className="p-3 font-mono">{status}</td>
                      <td className="p-3 font-mono text-xs font-semibold text-blue-700">
                        {code}
                      </td>
                      <td className="p-3 text-slate-600">{description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-5 space-y-4">
              <CodeExample
                title="Missing API key"
                language="JSON example"
                code={authError}
              />
              <CodeExample
                title="Rate limit exceeded"
                language="JSON example"
                code={rateLimitError}
              />
            </div>
            <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold text-slate-900">
                Troubleshooting tips
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
                <li>401: check that the X-API-Key header is present.</li>
                <li>401: verify the key is active and has not expired or been revoked.</li>
                <li>400: check parameter names, values, date format, and salary range.</li>
                <li>429: wait for Retry-After seconds before retrying.</li>
                <li>503: the rate-limit service may be unavailable; retry later.</li>
                <li>500: check the backend logs for the corresponding server error.</li>
              </ul>
            </div>
          </section>

          <section id="examples" className="scroll-mt-6">
            <SectionTitle
              eyebrow="Integration examples"
              title="Copyable code examples"
              description="Use these examples as a starting point for your own application."
            />
            <div className="space-y-5">
              <CodeExample
                title="cURL — complete job search"
                language="Windows curl.exe"
                code={jobsCurl}
              />
              <CodeExample
                title="PowerShell — complete job search"
                language="Windows PowerShell"
                code={jobsPowerShell}
              />
              <CodeExample
                title="cURL — usage analytics"
                language="Windows curl.exe"
                code={usageCurl}
              />
              <CodeExample
                title="PowerShell — usage analytics"
                language="Windows PowerShell"
                code={usagePowerShell}
              />
              <CodeExample
                title="JavaScript — fetch jobs"
                language="JavaScript"
                code={`const apiKey = process.env.JOBFLOW_API_KEY;

const response = await fetch(
  "${DEVELOPER_BASE}/jobs?limit=10",
  {
    method: "GET",
    headers: {
      "X-API-Key": apiKey
    }
  }
);

const result = await response.json();

if (!response.ok) {
  throw new Error(result.error?.message ?? "API request failed");
}

console.log(result.data);`}
              />
            </div>
          </section>

          <footer className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold text-slate-900">
              Ready to build with JobFlow?
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Generate an API key, make your first request, and use the
              response data in your application.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a
                href="/keys"
                className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Manage API keys
              </a>
              <a
                href="/playground"
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Open API Playground
              </a>
            </div>
            <p className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-400">
              JobFlow Developer Platform · API v1 · Local development documentation
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}

export default Documentation;
