
import { Hono } from "hono";
import { z } from "zod";
import { pool } from "../db/index.js";

export const jobRoutes = new Hono();

/**
 * Job search query parameters.
 *
 * Example:
 * /developer/jobs?q=React&location=India&remote=true&page=1&limit=20
 */
const searchSchema = z.object({
  q: z.string().trim().min(1).max(200).optional(),
  company: z.string().trim().min(1).max(150).optional(),
  location: z.string().trim().min(1).max(150).optional(),
  remote: z.enum(["true", "false"]).optional(),
  employmentType: z.string().trim().min(1).max(50).optional(),
  experienceLevel: z.string().trim().min(1).max(50).optional(),
  minSalary: z.coerce.number().finite().min(0).optional(),
  maxSalary: z.coerce.number().finite().min(0).optional(),
  publishedAfter: z.string().date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z
    .enum(["newest", "oldest", "salary_high", "salary_low"])
    .default("newest"),
});

jobRoutes.get("/", async (c) => {
  const routeStartedAt = performance.now();

  // Read and validate query parameters.
  const parsed = searchSchema.safeParse({
    q: c.req.query("q"),
    company: c.req.query("company"),
    location: c.req.query("location"),
    remote: c.req.query("remote"),
    employmentType: c.req.query("employmentType"),
    experienceLevel: c.req.query("experienceLevel"),
    minSalary: c.req.query("minSalary"),
    maxSalary: c.req.query("maxSalary"),
    publishedAfter: c.req.query("publishedAfter"),
    page: c.req.query("page"),
    limit: c.req.query("limit"),
    sortBy: c.req.query("sortBy"),
  });

  if (!parsed.success) {
    return c.json(
      {
        success: false,
        error: {
          code: "INVALID_SEARCH_PARAMETERS",
          message: "Invalid search parameters",
          details: parsed.error.flatten(),
        },
      },
      400
    );
  }

  const filters = parsed.data;

  // Validate salary range.
  if (
    filters.minSalary !== undefined &&
    filters.maxSalary !== undefined &&
    filters.minSalary > filters.maxSalary
  ) {
    return c.json(
      {
        success: false,
        error: {
          code: "INVALID_SALARY_RANGE",
          message: "minSalary cannot be greater than maxSalary",
        },
      },
      400
    );
  }

  // Only active jobs that have not expired are returned.
  const conditions: string[] = [
    "j.is_active = TRUE",
    "(j.expires_at IS NULL OR j.expires_at > NOW())",
  ];

  const values: unknown[] = [];

  // Safely add parameterized SQL conditions.
  function addCondition(sql: string, value: unknown) {
    values.push(value);
    conditions.push(sql.replace("?", `$${values.length}`));
  }

  // Keyword search across title, company and description.
  if (filters.q) {
    values.push(`%${filters.q}%`);
    const index = values.length;

    conditions.push(`
      (
        j.title ILIKE $${index}
        OR j.company ILIKE $${index}
        OR j.description ILIKE $${index}
      )
    `);
  }

  // Company filter.
  if (filters.company) {
    addCondition("j.company ILIKE ?", `%${filters.company}%`);
  }

  // Location filter.
  if (filters.location) {
    addCondition("j.location ILIKE ?", `%${filters.location}%`);
  }

  // Remote or onsite filter.
  if (filters.remote !== undefined) {
    addCondition("j.is_remote = ?", filters.remote === "true");
  }

  // Employment type filter.
  if (filters.employmentType) {
    addCondition("j.employment_type ILIKE ?", filters.employmentType);
  }

  // Experience level filter.
  if (filters.experienceLevel) {
    addCondition("j.experience_level ILIKE ?", filters.experienceLevel);
  }

  // Minimum salary filter.
  if (filters.minSalary !== undefined) {
    addCondition(
      "COALESCE(j.salary_max, j.salary_min) >= ?",
      filters.minSalary
    );
  }

  // Maximum salary filter.
  if (filters.maxSalary !== undefined) {
    addCondition(
      "COALESCE(j.salary_min, j.salary_max) <= ?",
      filters.maxSalary
    );
  }

  // Published date filter.
  if (filters.publishedAfter) {
    addCondition("j.published_at >= ?::date", filters.publishedAfter);
  }

  const whereClause = conditions.join(" AND ");

  // Sorting is selected from a fixed whitelist.
  const sortOptions: Record<string, string> = {
    newest: `
      j.published_at DESC NULLS LAST,
      j.created_at DESC
    `,
    oldest: `
      j.published_at ASC NULLS LAST,
      j.created_at ASC
    `,
    salary_high: `
      COALESCE(j.salary_max, j.salary_min) DESC NULLS LAST,
      j.published_at DESC NULLS LAST
    `,
    salary_low: `
      COALESCE(j.salary_min, j.salary_max) ASC NULLS LAST,
      j.published_at DESC NULLS LAST
    `,
  };

  const orderBy = sortOptions[filters.sortBy];

  const offset = (filters.page - 1) * filters.limit;

  // Add pagination parameters after the filter parameters.
  const dataValues = [
    ...values,
    filters.limit,
    offset,
  ];

    try {
    // Measure connection acquisition and SQL execution separately.
    const jobsResult = await (async () => {
      const acquireStartedAt = performance.now();

      // Wait for a PostgreSQL connection from the pool.
      const client = await pool.connect();

      const acquireDurationMs = Math.round(
        performance.now() - acquireStartedAt
      );

      console.log(
        `[DB-PERFORMANCE] connection_acquire=${acquireDurationMs}ms`
      );

      console.log(
        `[DB-POOL] total=${pool.totalCount} idle=${pool.idleCount} waiting=${pool.waitingCount}`
      );

      try {
        // Measure only SQL execution time.
        const queryStartedAt = performance.now();

        const result = await client.query(
          `
            WITH filtered_jobs AS (
              SELECT j.*
              FROM jobs j
              WHERE ${whereClause}
            ),

            total_count AS (
              SELECT COUNT(*)::int AS total
              FROM filtered_jobs
            ),

            paginated_jobs AS (
              SELECT *
              FROM filtered_jobs j
              ORDER BY ${orderBy}
              LIMIT $${dataValues.length - 1}
              OFFSET $${dataValues.length}
            )

            SELECT
              j.id,
              j.title,
              j.company,
              j.location,
              j.description,
              j.employment_type,
              j.experience_level,
              j.is_remote,
              j.salary_min,
              j.salary_max,
              j.salary_currency,
              j.published_at,
              j.expires_at,
              j.apply_url,
              j.source_url,
              j.source_id,
              s.name AS source_name,
              total_count.total AS total_count

            FROM total_count

            LEFT JOIN paginated_jobs j
              ON TRUE

            LEFT JOIN sources s
              ON s.id = j.source_id

            ORDER BY ${orderBy}
          `,
          dataValues
        );

        const queryDurationMs = Math.round(
          performance.now() - queryStartedAt
        );

        console.log(
          `[DB-PERFORMANCE] sql_execution=${queryDurationMs}ms`
        );

        console.log(
          `[DB-PERFORMANCE] total_database=${acquireDurationMs + queryDurationMs}ms`
        );

        return result;
      } finally {
        // Always return the connection to the pool.
        client.release();
      }
    })();

    // The LEFT JOIN returns one row with a null job ID when
    // the requested page has no jobs. Keep the total count.
    const total = Number(
      jobsResult.rows[0]?.total_count ?? 0
    );

    // Remove the internal count field from each job.
    const jobs = jobsResult.rows
      .filter((row) => row.id !== null)
      .map(({ total_count, ...job }) => job);

    // Measure total route processing time.
    const totalRouteMs = Math.round(
      performance.now() - routeStartedAt
    );

    console.log(
      `[JOBS-PERFORMANCE] total_route=${totalRouteMs}ms`
    );

    const totalPages = Math.ceil(total / filters.limit);

    return c.json({
      success: true,

      data: jobs,

      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages,
        hasNextPage: offset + jobs.length < total,
      },

      appliedFilters: {
        q: filters.q ?? null,
        company: filters.company ?? null,
        location: filters.location ?? null,
        remote: filters.remote ?? null,
        employmentType: filters.employmentType ?? null,
        experienceLevel: filters.experienceLevel ?? null,
        minSalary: filters.minSalary ?? null,
        maxSalary: filters.maxSalary ?? null,
        publishedAfter: filters.publishedAfter ?? null,
        sortBy: filters.sortBy,
      },
    });
  } catch (error) {
    console.error("Job search error:", error);

    return c.json(
      {
        success: false,
        error: {
          code: "JOB_SEARCH_FAILED",
          message: "Could not search jobs",
        },
      },
      500
    );
  }
});
