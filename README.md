# JobFlow — Job Search Crawler & Developer API Platform

[![Live Frontend](https://img.shields.io/badge/Frontend-Live-brightgreen)](https://job-search-platform-one.vercel.app/)
[![Backend API](https://img.shields.io/badge/Backend-Render-blue)](https://job-search-platform-1.onrender.com/health)
[![TypeScript](https://img.shields.io/badge/TypeScript-Backend%20%26%20Frontend-blue)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL-336791)](https://www.postgresql.org/)

**JobFlow** is a job-search and developer API platform designed to collect, manage, search, and expose job listings through an authenticated API.

The project combines a TypeScript backend, PostgreSQL database, Redis-based caching and rate limiting, and a React frontend. It focuses on secure API access, efficient database operations, and measurable backend performance optimization.

## Live Demo

| Component | URL |
|---|---|
| Frontend | https://job-search-platform-4j5j5b5eo-vedicopthegreat-sudos-projects.vercel.app/ |
| Backend | https://job-search-platform-1.onrender.com |
| Backend Health Check | https://job-search-platform-1.onrender.com/health |
| GitHub Repository | https://github.com/vedicopthegreat-sudo/job-search-platform |

## Key Features

- **Job Search API:** Retrieve and search job listings using query parameters.
- **API-Key Authentication:** Protect developer endpoints using user-provided API keys.
- **Rate Limiting:** Redis-backed request rate limiting.
- **Authentication Caching:** Redis caching to reduce repeated database lookups during API-key authentication.
- **PostgreSQL Database:** Persistent storage for job listings and application data.
- **Database Optimization:** Consolidated job count and data retrieval into a single SQL query using a CTE-based approach.
- **Performance Monitoring:** Instrumentation for authentication, Redis operations, database connection acquisition, SQL execution, and total request duration.
- **Crawler Infrastructure:** Job collection scripts and a BullMQ-based crawling worker.
- **Frontend Application:** React and TypeScript-based user interface.

## Performance Engineering & Optimization

One of the main engineering goals of JobFlow was to improve API response time without removing API-key authentication or compromising the security model.

I benchmarked the authenticated developer jobs endpoint:

`GET /api/v1/developer/jobs?limit=10&q=tech`

The endpoint was tested using a developer-provided API key through the `x-api-key` request header.

### Before vs. After Optimization

| Metric | Before | After |
|---|---:|---:|
| Average response time | 1,990.4 ms | **691.03 ms** |
| Fastest response | 1,276 ms | **295 ms** |
| Slowest response | 3,800 ms | **1,306 ms** |
| Successful requests | 10/10 | **30/30** |

### Result

**Approximately 65.3% reduction in average API response time.**

The optimized benchmark average was approximately **2.88× faster** than the earlier baseline.

### Benchmark Methodology

- Endpoint: `GET /api/v1/developer/jobs?limit=10&q=tech`
- Authentication: Developer API key using `x-api-key`
- Concurrent requests: 10 per test run
- Initial baseline: One batch of 10 concurrent requests
- Optimized benchmark: Three batches of 10 concurrent requests
- Total optimized requests: 30
- Successful optimized responses: 30/30 HTTP 200

The optimized result is the average of the three runs:

| Test run | Average response time |
|---|---:|
| Run 1 | 726.6 ms |
| Run 2 | 558.2 ms |
| Run 3 | 788.3 ms |
| **Overall average** | **691.03 ms** |

These are observed application-level response times from the deployed environment, not isolated database execution times. Results can vary with hosting conditions, network latency, and concurrent workload. This benchmark represents a small-scale concurrency test, not a maximum-capacity or production-scale load test.

### Optimization Work

The performance improvements involved:

1. Redis-backed API-key authentication caching to reduce repeated database lookups.
2. Redis-based rate limiting to avoid unnecessary database work for request counting.
3. Combining job count and job retrieval into a single SQL query using a Common Table Expression (CTE).
4. Measuring PostgreSQL connection acquisition separately from SQL execution.
5. Adding performance instrumentation to identify backend bottlenecks.
6. Testing the authenticated endpoint under concurrent requests.

**The key engineering outcome:** Improved API responsiveness while retaining API-key-based access control.

## Technology Stack

| Layer | Technologies |
|---|---|
| Backend | Node.js, TypeScript, Hono |
| Frontend | React, TypeScript, Vite |
| Database | PostgreSQL |
| ORM | Drizzle ORM |
| Caching | Redis / Valkey, ioredis |
| Queue | BullMQ |
| Authentication | API-key-based authentication |
| Validation | Zod |
| Backend Testing | Vitest |
| Backend Hosting | Render |
| Frontend Hosting | Vercel |

## Architecture Overview

```text
                 Developer / User
                        |
                        v
                React Frontend
                        |
                        v
                  Hono API
                        |
              API-Key Authentication
                        |
                 Redis Cache
                        |
                 Redis Rate Limit
                        |
                        v
                 API Route Layer
                        |
                 PostgreSQL
                        |
                  Job Listings
```

Job collection infrastructure uses crawling scripts and a BullMQ worker to support background job-processing workflows.

## API Usage

### Search Jobs

**Endpoint**

```http
GET /api/v1/developer/jobs?limit=10&q=tech
```

**Base URL**

```text
https://job-search-platform-1.onrender.com
```

**Authentication Header**

```http
x-api-key: YOUR_DEVELOPER_API_KEY
```

**Example using PowerShell**

```powershell
$apiKey = "YOUR_DEVELOPER_API_KEY"

Invoke-RestMethod `
  -Uri "https://job-search-platform-1.onrender.com/api/v1/developer/jobs?limit=10&q=tech" `
  -Headers @{ "x-api-key" = $apiKey } `
  -Method GET
```

Never commit real API keys, database credentials, JWT secrets, or Redis connection URLs to source control.

## Local Development

### Prerequisites

- Node.js
- npm
- PostgreSQL
- Redis-compatible service

### 1. Clone the repository

```bash
git clone https://github.com/vedicopthegreat-sudo/job-search-platform.git

cd job-search-platform
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create your local environment file using the provided example:

```powershell
Copy-Item .env.example .env
```

Configure the required database, Redis, authentication, and application settings in `.env`.

Do not commit `.env` or expose its contents.

### 4. Run database migrations

```bash
npm run db:migrate
```

### 5. Start the backend development server

```bash
npm run dev
```

### 6. Build the backend

```bash
npm run build
```

### 7. Run tests

```bash
npm test
```

## Available Backend Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start backend in development mode |
| `npm run build` | Compile TypeScript |
| `npm run typecheck` | Run TypeScript checks |
| `npm test` | Run tests |
| `npm run test:watch` | Run tests in watch mode |
| `npm run db:generate` | Generate database migrations |
| `npm run db:migrate` | Apply database migrations |
| `npm run db:studio` | Open Drizzle Studio |
| `npm run crawl:jobicy` | Run the Jobicy crawling script |
| `npm run worker:crawl` | Start the crawling worker |

## Project Structure

```text
job-search-platform/
│
├── apps/
│   └── web/                 # Frontend application
│
├── src/
│   ├── middleware/          # Authentication and middleware
│   ├── routes/              # API routes
│   ├── db/                  # Database configuration and schema
│   ├── scripts/             # Crawling scripts
│   ├── workers/             # Background workers
│   └── server.ts            # Backend server entry point
│
├── .env.example             # Environment variable template
├── Dockerfile
├── docker-compose.yml
├── drizzle.config.ts
├── package.json
└── README.md
```

## Engineering Focus

JobFlow demonstrates practical backend engineering concepts:

- Building authenticated REST APIs.
- Managing API keys and access control.
- Implementing Redis caching and rate limiting.
- Designing PostgreSQL queries and database access patterns.
- Measuring connection-pool acquisition and SQL execution time.
- Running concurrent API performance tests.
- Structuring job-crawling and background-worker infrastructure.
- Deploying a full-stack TypeScript application.

## Future Improvements

- Expand automated integration and end-to-end test coverage.
- Publish complete OpenAPI documentation.
- Introduce more comprehensive performance benchmarks, including p50, p95, and p99 latency.
- Improve crawler scheduling, retry handling, and monitoring.
- Evaluate performance under higher concurrent workloads.
- Improve production observability and error tracking.

## Author

**JobFlow — Job Search Crawler & Developer API Platform**

GitHub: https://github.com/vedicopthegreat-sudo/job-search-platform

---

*Built as a practical full-stack engineering project focused on secure API development, job data collection, backend performance optimization, and developer-oriented infrastructure.*
