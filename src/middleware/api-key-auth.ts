
import type { MiddlewareHandler } from "hono";
import { eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { apiKeys, appUsers } from "../db/schema.js";
import { hashApiKey } from "../services/api-key.js";

export const apiKeyAuth: MiddlewareHandler = async (c, next) => {
  const apiKey = c.req.header("X-API-Key");

  if (!apiKey) {
    return c.json({
      success: false,
      error: {
        code: "API_KEY_REQUIRED",
        message: "Provide your API key using the X-API-Key header"
      }
    }, 401);
  }

  if (!apiKey.startsWith("jf_live_")) {
    return c.json({
      success: false,
      error: {
        code: "INVALID_API_KEY",
        message: "Invalid API key"
      }
    }, 401);
  }

  try {
    const authStartedAt = performance.now();

    const keyHash = hashApiKey(apiKey);

    const [record] = await db
      .select({
        id: apiKeys.id,
        userId: apiKeys.userId,
        status: apiKeys.status,
        rateLimitPerMinute: apiKeys.rateLimitPerMinute,
        expiresAt: apiKeys.expiresAt,
        userActive: appUsers.isActive
      })
      .from(apiKeys)
      .innerJoin(appUsers, eq(apiKeys.userId, appUsers.id))
      .where(eq(apiKeys.keyHash, keyHash))
      .limit(1);

    const authDurationMs = Math.round(
      performance.now() - authStartedAt
    );

    console.log(
      `[AUTH-PERFORMANCE] database_lookup=${authDurationMs}ms`
    );

    if (
      !record ||
      record.status !== "active" ||
      !record.userActive ||
      (record.expiresAt !== null &&
        record.expiresAt.getTime() <= Date.now())
    ) {
      return c.json({
        success: false,
        error: {
          code: "INVALID_API_KEY",
          message: "API key is invalid, expired or revoked"
        }
      }, 401);
    }

    c.set("apiKey", {
      id: record.id,
      userId: record.userId,
      rateLimitPerMinute: record.rateLimitPerMinute
    });

    await next();
  } catch (error) {
    console.error("API key authentication error:", error);

    return c.json({
      success: false,
      error: {
        code: "API_KEY_AUTH_ERROR",
        message: "Unable to authenticate API key"
      }
    }, 500);
  }
};
