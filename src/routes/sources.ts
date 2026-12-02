import { Hono } from "hono";
import { z } from "zod";
import { eq, desc } from "drizzle-orm";

import { db } from "../db/index.js";
import { sources } from "../db/schema.js";
import { authMiddleware } from "../middleware/auth.js";
import { requireRole } from "../middleware/require-role.js";

import { validateApiSourceConfig } from "../connectors/api-source-config.js";
import { fetchConfiguredApi } from "../connectors/universal-api.js";
import { normalizeApiJobs } from "../services/api-normalizer.js";

const sourceRoutes = new Hono();

const sourceConfigSchema = z.record(z.string(), z.unknown());

const createSourceSchema = z.object({
  name: z.string().trim().min(2).max(100),
  baseUrl: z.string().trim().url().max(2000),
  attributionUrl: z.string().trim().url().max(2000).optional().or(z.literal("")),
  config: sourceConfigSchema
});

const updateSourceSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  baseUrl: z.string().trim().url().max(2000).optional(),
  attributionUrl: z.string().trim().url().max(2000).optional().or(z.literal("")),
  config: sourceConfigSchema.optional()
});

function validateApiUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      Boolean(url.hostname)
    );
  } catch {
    return false;
  }
}

function publicSource(source: typeof sources.$inferSelect) {
  return {
    id: source.id,
    name: source.name,
    type: source.type,
    baseUrl: source.baseUrl,
    status: source.status,
    attributionUrl: source.attributionUrl,
    lastSyncedAt: source.lastSyncedAt,
    createdAt: source.createdAt,
    updatedAt: source.updatedAt
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected error";
}

sourceRoutes.use("*", authMiddleware);

// GET /api/v1/sources
// Admin and staff can view source summaries.
// Config is intentionally not returned here.
sourceRoutes.get("/", requireRole("admin", "staff"), async (c) => {
  try {
    const result = await db
      .select()
      .from(sources)
      .orderBy(desc(sources.createdAt));

    return c.json({
      success: true,
      count: result.length,
      data: result.map(publicSource)
    });
  } catch (error) {
    console.error("Fetch sources error:", error);

    return c.json({
      success: false,
      error: {
        code: "DATABASE_ERROR",
        message: "Unable to retrieve sources"
      }
    }, 500);
  }
});

// GET /api/v1/sources/:id/config
// Admin only. Returns config, which contains env variable NAMES,
// never the actual environment variable values.
sourceRoutes.get("/:id/config", requireRole("admin"), async (c) => {
  const id = c.req.param("id");

  if (!z.string().uuid().safeParse(id).success) {
    return c.json({
      success: false,
      error: { code: "INVALID_SOURCE_ID", message: "Invalid source ID" }
    }, 400);
  }

  try {
    const [source] = await db
      .select()
      .from(sources)
      .where(eq(sources.id, id))
      .limit(1);

    if (!source) {
      return c.json({
        success: false,
        error: { code: "SOURCE_NOT_FOUND", message: "Source was not found" }
      }, 404);
    }

    return c.json({
      success: true,
      data: {
        id: source.id,
        name: source.name,
        baseUrl: source.baseUrl,
        attributionUrl: source.attributionUrl,
        config: source.config
      }
    });
  } catch (error) {
    console.error("Fetch source config error:", error);

    return c.json({
      success: false,
      error: {
        code: "DATABASE_ERROR",
        message: "Unable to retrieve source configuration"
      }
    }, 500);
  }
});

// POST /api/v1/sources/test
// Admin only. Tests an unsaved API configuration using a real request.
sourceRoutes.post("/test", requireRole("admin"), async (c) => {
  const body = await c.req.json().catch(() => null);

  const parsed = z.object({
    baseUrl: z.string().trim().url().max(2000),
    config: sourceConfigSchema
  }).safeParse(body);

  if (!parsed.success) {
    return c.json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Provide a valid HTTPS API URL and configuration"
      }
    }, 400);
  }

  if (!validateApiUrl(parsed.data.baseUrl)) {
    return c.json({
      success: false,
      error: {
        code: "INVALID_API_URL",
        message: "The API endpoint must use HTTPS and cannot contain URL credentials"
      }
    }, 400);
  }

  try {
    const config = validateApiSourceConfig(parsed.data.config);

    const records = await fetchConfiguredApi(
      parsed.data.baseUrl,
      config
    );

    const normalizedJobs = normalizeApiJobs(records, config);

    return c.json({
      success: true,
      message: "API connection test completed",
      data: {
        fetchedRecords: records.length,
        validJobs: normalizedJobs.length,
        rejectedRecords: records.length - normalizedJobs.length,
        sampleJobs: normalizedJobs.slice(0, 3)
      }
    });
  } catch (error) {
    console.error("Test API error:", errorMessage(error));

    return c.json({
      success: false,
      error: {
        code: "API_TEST_FAILED",
        message: errorMessage(error)
      }
    }, 400);
  }
});

// POST /api/v1/sources
// Admin only: create a configurable API source.
sourceRoutes.post("/", requireRole("admin"), async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = createSourceSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Provide a source name, HTTPS endpoint, and API configuration"
      }
    }, 400);
  }

  const { name, baseUrl, attributionUrl } = parsed.data;

  if (!validateApiUrl(baseUrl)) {
    return c.json({
      success: false,
      error: {
        code: "INVALID_API_URL",
        message: "API endpoints must use HTTPS and cannot contain URL credentials"
      }
    }, 400);
  }

  if (attributionUrl && !/^https?:\/\//i.test(attributionUrl)) {
    return c.json({
      success: false,
      error: {
        code: "INVALID_ATTRIBUTION_URL",
        message: "Attribution URL must use HTTP or HTTPS"
      }
    }, 400);
  }

  let config;

  try {
    config = validateApiSourceConfig(parsed.data.config);
  } catch (error) {
    return c.json({
      success: false,
      error: {
        code: "INVALID_SOURCE_CONFIG",
        message: errorMessage(error)
      }
    }, 400);
  }

  try {
    const [created] = await db
      .insert(sources)
      .values({
        name,
        type: "api",
        baseUrl,
        status: "active",
        config,
        attributionUrl: attributionUrl || null
      })
      .returning();

    if (!created) {
      throw new Error("Source creation failed");
    }

    return c.json({
      success: true,
      message: "API source created successfully",
      data: publicSource(created)
    }, 201);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return c.json({
        success: false,
        error: {
          code: "SOURCE_ALREADY_EXISTS",
          message: "A source with this name already exists"
        }
      }, 409);
    }

    console.error("Create source error:", error);

    return c.json({
      success: false,
      error: {
        code: "DATABASE_ERROR",
        message: "Unable to create source"
      }
    }, 500);
  }
});

// PATCH /api/v1/sources/:id
// Admin only: update source details or API configuration.
sourceRoutes.patch("/:id", requireRole("admin"), async (c) => {
  const id = c.req.param("id");

  if (!z.string().uuid().safeParse(id).success) {
    return c.json({
      success: false,
      error: { code: "INVALID_SOURCE_ID", message: "Invalid source ID" }
    }, 400);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = updateSourceSchema.safeParse(body);

  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
    return c.json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Provide at least one valid source field to update"
      }
    }, 400);
  }

  const updates = parsed.data;

  if (updates.baseUrl && !validateApiUrl(updates.baseUrl)) {
    return c.json({
      success: false,
      error: {
        code: "INVALID_API_URL",
        message: "API endpoints must use HTTPS and cannot contain URL credentials"
      }
    }, 400);
  }

  if (
    updates.attributionUrl &&
    !/^https?:\/\//i.test(updates.attributionUrl)
  ) {
    return c.json({
      success: false,
      error: {
        code: "INVALID_ATTRIBUTION_URL",
        message: "Attribution URL must use HTTP or HTTPS"
      }
    }, 400);
  }

  let validatedConfig;

  if (updates.config) {
    try {
      validatedConfig = validateApiSourceConfig(updates.config);
    } catch (error) {
      return c.json({
        success: false,
        error: {
          code: "INVALID_SOURCE_CONFIG",
          message: errorMessage(error)
        }
      }, 400);
    }
  }

  try {
    const [updated] = await db
      .update(sources)
      .set({
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.baseUrl !== undefined ? { baseUrl: updates.baseUrl } : {}),
        ...(updates.attributionUrl !== undefined
          ? { attributionUrl: updates.attributionUrl || null }
          : {}),
        ...(validatedConfig !== undefined ? { config: validatedConfig } : {}),
        updatedAt: new Date()
      })
      .where(eq(sources.id, id))
      .returning();

    if (!updated) {
      return c.json({
        success: false,
        error: { code: "SOURCE_NOT_FOUND", message: "Source was not found" }
      }, 404);
    }

    return c.json({
      success: true,
      message: "Source updated successfully",
      data: publicSource(updated)
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return c.json({
        success: false,
        error: {
          code: "SOURCE_ALREADY_EXISTS",
          message: "Another source already uses this name"
        }
      }, 409);
    }

    console.error("Update source error:", error);

    return c.json({
      success: false,
      error: {
        code: "DATABASE_ERROR",
        message: "Unable to update source"
      }
    }, 500);
  }
});

// PATCH /api/v1/sources/:id/status
sourceRoutes.patch("/:id/status", requireRole("admin"), async (c) => {
  const id = c.req.param("id");

  if (!z.string().uuid().safeParse(id).success) {
    return c.json({
      success: false,
      error: { code: "INVALID_SOURCE_ID", message: "Invalid source ID" }
    }, 400);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = z.object({
    status: z.enum(["active", "disabled"])
  }).safeParse(body);

  if (!parsed.success) {
    return c.json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Status must be active or disabled"
      }
    }, 400);
  }

  try {
    const [updated] = await db
      .update(sources)
      .set({
        status: parsed.data.status,
        updatedAt: new Date()
      })
      .where(eq(sources.id, id))
      .returning();

    if (!updated) {
      return c.json({
        success: false,
        error: { code: "SOURCE_NOT_FOUND", message: "Source was not found" }
      }, 404);
    }

    return c.json({
      success: true,
      message: `Source ${parsed.data.status === "active" ? "enabled" : "disabled"} successfully`,
      data: publicSource(updated)
    });
  } catch (error) {
    console.error("Change source status error:", error);

    return c.json({
      success: false,
      error: {
        code: "DATABASE_ERROR",
        message: "Unable to change source status"
      }
    }, 500);
  }
});

// DELETE /api/v1/sources/:id
sourceRoutes.delete("/:id", requireRole("admin"), async (c) => {
  const id = c.req.param("id");

  if (!z.string().uuid().safeParse(id).success) {
    return c.json({
      success: false,
      error: { code: "INVALID_SOURCE_ID", message: "Invalid source ID" }
    }, 400);
  }

  try {
    const [deleted] = await db
      .delete(sources)
      .where(eq(sources.id, id))
      .returning({ id: sources.id });

    if (!deleted) {
      return c.json({
        success: false,
        error: { code: "SOURCE_NOT_FOUND", message: "Source was not found" }
      }, 404);
    }

    return c.json({
      success: true,
      message: "Source deleted successfully",
      data: deleted
    });
  } catch (error) {
    console.error("Delete source error:", error);

    return c.json({
      success: false,
      error: {
        code: "DATABASE_ERROR",
        message: "Unable to delete source"
      }
    }, 500);
  }
});

export default sourceRoutes;