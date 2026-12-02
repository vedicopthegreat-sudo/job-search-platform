
export interface JobicyJob {
  id: number;
  url: string;
  jobTitle: string;
  companyName: string;
  jobGeo?: string;
  jobType?: string[];
  jobLevel?: string;
  jobDescription?: string;
  jobExcerpt?: string;
  pubDate?: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
}

interface JobicyResponse {
  jobs?: JobicyJob[];
  nextCursor?: string | null;
}

const DEFAULT_JOBICY_API = "https://jobicy.com/api/jobs";

export async function fetchJobicyJobs(
  apiEndpoint = DEFAULT_JOBICY_API
): Promise<JobicyJob[]> {
  const url = new URL(apiEndpoint);

  // This connector currently supports the Jobicy API only.
  // Restrict the destination and reject redirects to reduce SSRF risk.
  if (
    url.protocol !== "https:" ||
    url.hostname !== "jobicy.com" ||
    url.pathname !== "/api/jobs" ||
    url.username ||
    url.password
  ) {
    throw new Error(
      "This connector only supports https://jobicy.com/api/jobs"
    );
  }

  url.searchParams.set("count", "100");

  const response = await fetch(url, {
    redirect: "error",
    headers: {
      Accept: "application/json",
      "User-Agent": "JobFlow-Job-Crawler/1.0"
    },
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error(`Jobicy API returned HTTP ${response.status}`);
  }

  const data = (await response.json()) as JobicyResponse;

  if (!Array.isArray(data.jobs)) {
    throw new Error("Jobicy API response did not contain a jobs array");
  }

  return data.jobs;
}
