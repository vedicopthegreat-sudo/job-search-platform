import { Hono } from "hono";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { hash, compare } from "bcryptjs";
import { SignJWT } from "jose";

import { db } from "../db/index.js";
import { appUsers } from "../db/schema.js";
import { authMiddleware } from "../middleware/auth.js";

const authRoutes = new Hono();

const registerSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72)
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72)
});

const secretValue = process.env.JWT_SECRET;

if (!secretValue || secretValue.length < 32) {
  throw new Error("JWT_SECRET must contain at least 32 characters");
}

const secret = new TextEncoder().encode(secretValue);

async function createToken(user: {
  id: string;
  email: string;
  role: string;
}) {
  return new SignJWT({
    email: user.email,
    role: user.role
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuer("jobflow-api")
    .setAudience("jobflow-client")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);
}

// Register a new developer
authRoutes.post("/register", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Enter a valid email and a password of at least 8 characters"
      }
    }, 400);
  }

  const email = parsed.data.email.toLowerCase();

  try {
    const passwordHash = await hash(parsed.data.password, 12);

    const [user] = await db
      .insert(appUsers)
      .values({
        email,
        passwordHash,
        role: "developer"
      })
      .returning({
        id: appUsers.id,
        email: appUsers.email,
        role: appUsers.role
      });

    if (!user) {
      throw new Error("User creation failed");
    }

    const token = await createToken(user);

    return c.json({
      success: true,
      message: "Account created successfully",
      data: {
        user,
        token,
        tokenType: "Bearer",
        expiresIn: 3600
      }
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
          code: "EMAIL_ALREADY_EXISTS",
          message: "An account with this email already exists"
        }
      }, 409);
    }

    console.error("Registration error:", error);

    return c.json({
      success: false,
      error: {
        code: "REGISTRATION_FAILED",
        message: "Unable to create your account"
      }
    }, 500);
  }
});

// Login
authRoutes.post("/login", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Enter a valid email and password"
      }
    }, 400);
  }

  const email = parsed.data.email.toLowerCase();

  try {
    const [user] = await db
      .select()
      .from(appUsers)
      .where(eq(appUsers.email, email))
      .limit(1);

    if (!user || !user.isActive) {
      return c.json({
        success: false,
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Email or password is incorrect"
        }
      }, 401);
    }

    const passwordMatches = await compare(
      parsed.data.password,
      user.passwordHash
    );

    if (!passwordMatches) {
      return c.json({
        success: false,
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Email or password is incorrect"
        }
      }, 401);
    }

    if (
  user.role !== "admin" &&
  user.role !== "staff" &&
  user.role !== "developer"
)  {
      return c.json({
        success: false,
        error: {
          code: "INVALID_ACCOUNT_ROLE",
          message: "This account does not have a valid role"
        }
      }, 403);
    }

    const token = await createToken(user);

    return c.json({
      success: true,
      message: "Login successful",
      data: {
        user: {
          id: user.id,
          email: user.email,
          role: user.role
        },
        token,
        tokenType: "Bearer",
        expiresIn: 3600
      }
    });
  } catch (error) {
    console.error("Login error:", error);

    return c.json({
      success: false,
      error: {
        code: "LOGIN_FAILED",
        message: "Unable to log in"
      }
    }, 500);
  }
});

// Get the currently authenticated user
authRoutes.get("/me", authMiddleware, (c) => {
  return c.json({
    success: true,
    data: {
      user: c.get("user")
    }
  });
});

export default authRoutes;
