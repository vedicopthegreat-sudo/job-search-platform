import { Hono } from "hono";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { apiKeys } from "../db/schema.js";
import { authMiddleware } from "../middleware/auth.js";
import {
  generateApiKey,
  getApiKeyPrefix,
  hashApiKey
} from "../services/api-key.js";

const keyRoutes = new Hono();

keyRoutes.use("*", authMiddleware);

const createKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
  rateLimitPerMinute: z.number().int().min(1).max(600).default(60),
  expiresInDays: z.number().int().min(1).max(365).optional()
});

// Generate a new key
keyRoutes.post("/", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = createKeySchema.safeParse(body);

  if (!parsed.success) {
    return c.json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Provide a valid name, rate limit and optional expiry"
      }
    }, 400);
  }

  try {
    const user = c.get("user");

    const existingKeys = await db
      .select({ id: apiKeys.id })
      .from(apiKeys)
      .where(and(
        eq(apiKeys.userId, user.id),
        eq(apiKeys.status, "active")
      ));

    if (existingKeys.length >= 10) {
      return c.json({
        success: false,
        error: {
          code: "KEY_LIMIT_REACHED",
          message: "You can have at most 10 active API keys"
        }
      }, 409);
    }

    const rawKey = generateApiKey();

    const expiresAt = parsed.data.expiresInDays
      ? new Date(Date.now() + parsed.data.expiresInDays * 86400000)
      : null;

    const [created] = await db
      .insert(apiKeys)
      .values({
        userId: user.id,
        name: parsed.data.name,
        keyPrefix: getApiKeyPrefix(rawKey),
        keyHash: hashApiKey(rawKey),
        rateLimitPerMinute: parsed.data.rateLimitPerMinute,
        expiresAt
      })
      .returning({
        id: apiKeys.id,
        name: apiKeys.name,
        keyPrefix: apiKeys.keyPrefix,
        rateLimitPerMinute: apiKeys.rateLimitPerMinute,
        expiresAt: apiKeys.expiresAt,
        createdAt: apiKeys.createdAt
      });

    return c.json({
      success: true,
      message: "API key created. Copy it now; it will not be shown again.",
      data: {
        ...created,
        apiKey: rawKey
      }
    }, 201);
  } catch (error) {
    console.error("API key creation error:", error);

    return c.json({
      success: false,
      error: {
        code: "KEY_CREATION_FAILED",
        message: "Unable to create API key"
      }
    }, 500);
  }
});

// List the current user's keys.
// Never return stored hashes or full secrets.
keyRoutes.get("/", async (c) => {
  try {
    const user = c.get("user");

    const result = await db
      .select({
        id: apiKeys.id,
        name: apiKeys.name,
        keyPrefix: apiKeys.keyPrefix,
        status: apiKeys.status,
        rateLimitPerMinute: apiKeys.rateLimitPerMinute,
        lastUsedAt: apiKeys.lastUsedAt,
        expiresAt: apiKeys.expiresAt,
        createdAt: apiKeys.createdAt
      })
      .from(apiKeys)
      .where(eq(apiKeys.userId, user.id))
      .orderBy(desc(apiKeys.createdAt));

    return c.json({
      success: true,
      count: result.length,
      data: result
    });
  } catch (error) {
    console.error("API key listing error:", error);

    return c.json({
      success: false,
      error: {
        code: "KEY_LIST_FAILED",
        message: "Unable to retrieve API keys"
      }
    }, 500);
  }
});

// Revoke a key belonging to the current user.
keyRoutes.delete("/:id", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  try {
    const [revoked] = await db
      .update(apiKeys)
      .set({ status: "revoked" })
      .where(and(
        eq(apiKeys.id, id),
        eq(apiKeys.userId, user.id),
        eq(apiKeys.status, "active")
      ))
      .returning({ id: apiKeys.id });

    if (!revoked) {
      return c.json({
        success: false,
        error: {
          code: "KEY_NOT_FOUND",
          message: "Active API key not found"
        }
      }, 404);
    }

    return c.json({
      success: true,
      message: "API key revoked successfully"
    });
  } catch (error) {
    console.error("API key revocation error:", error);

    return c.json({
      success: false,
      error: {
        code: "KEY_REVOCATION_FAILED",
        message: "Unable to revoke API key"
      }
    }, 500);
  }
});

export default keyRoutes;
