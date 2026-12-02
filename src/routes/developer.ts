
import { Hono } from "hono";
import { apiKeyAuth } from "../middleware/api-key-auth.js";
import { rateLimitMiddleware } from "../middleware/rate-limit.js";
import { usageAnalyticsMiddleware } from "../middleware/usage-analytics.js";
import { jobRoutes } from "./jobs.js";
import { usageRoutes } from "./usage.js";

export const developerRoutes = new Hono();

// Middleware order matters:
// 1. Authenticate the API key.
// 2. Wrap the request with analytics.
// 3. Enforce the rate limit.
// This allows analytics to record rate-limit responses (429).
developerRoutes.use("*", apiKeyAuth);
developerRoutes.use("*", usageAnalyticsMiddleware);
developerRoutes.use("*", rateLimitMiddleware);

developerRoutes.route("/jobs", jobRoutes);
developerRoutes.route("/usage", usageRoutes);
