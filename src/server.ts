import "dotenv/config";

import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { cors } from "hono/cors";
import { logger } from "hono/logger";


import { db, pool, checkDatabaseConnection } from "./db/index.js";
import sourceRoutes from "./routes/sources.js";

import authRoutes from "./routes/auth.js";
import keyRoutes from "./routes/keys.js";
import { developerRoutes } from "./routes/developer.js";

import { crawlerRoutes } from "./routes/crawler.js";

const app = new Hono();

app.use("*", async (c, next) => {
  const startedAt = performance.now();

  await next();

  const totalMs = Math.round(performance.now() - startedAt);

  console.log(
    `[PERFORMANCE] ${c.req.method} ${c.req.path} ` +
    `status=${c.res.status} total=${totalMs}ms`
  );

  const headers = new Headers(c.res.headers);
  headers.set("Server-Timing", `total;dur=${totalMs}`);

  c.res = new Response(c.res.body, {
    status: c.res.status,
    statusText: c.res.statusText,
    headers,
  });
});

app.use(
  "*",
  cors({
   origin: (origin) => {
  const configuredOrigins = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const localOrigins = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175"
  ];

  return [...localOrigins, ...configuredOrigins].includes(origin)
    ? origin
    : undefined;
},
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-API-Key"],
  })
);

app.get("/", (c) => {
  return c.json({
    name: "JobFlow API",
    version: "1.0.0",
    message: "JobFlow backend is running"
  });
});

app.get("/health", async (c) => {
  try {
    const database = await checkDatabaseConnection();

    return c.json({
      status: "healthy",
      services: {
        api: "running",
        database: "connected"
      },
      databaseTime: database.current_time,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error("Health check failed:", error);

    return c.json({
      status: "unhealthy",
      services: {
        api: "running",
        database: "disconnected"
      }
    }, 503);
  }
});

const api = new Hono();

api.route("/auth", authRoutes);
api.route("/keys", keyRoutes);
api.route("/developer", developerRoutes);
api.route("/crawler", crawlerRoutes);
api.route("/sources", sourceRoutes);
app.route("/api/v1", api);

const port = Number(process.env.PORT || 3000);

const server = serve(
  {
    fetch: app.fetch,
    port
  },
  (info) => {
    console.log(`JobFlow API running at http://localhost:${info.port}`);
  }
);

async function shutdown() {
  console.log("Shutting down JobFlow API...");
  server.close();
  await pool.end();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
