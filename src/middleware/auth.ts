import type { MiddlewareHandler } from "hono";
import { jwtVerify } from "jose";

const secretValue = process.env.JWT_SECRET;

if (!secretValue || secretValue.length < 32) {
  throw new Error("JWT_SECRET must contain at least 32 characters");
}

const secret = new TextEncoder().encode(secretValue);

export const authMiddleware: MiddlewareHandler = async (c, next) => {
  const authorization = c.req.header("Authorization");

  if (!authorization || !authorization.startsWith("Bearer ")) {
    return c.json({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Authentication token is required"
      }
    }, 401);
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return c.json({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Authentication token is missing"
      }
    }, 401);
  }

  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
      issuer: "jobflow-api",
      audience: "jobflow-client"
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      (
  payload.role !== "admin" &&
  payload.role !== "staff" &&
  payload.role !== "developer"
    )
    ) {
      throw new Error("Invalid token payload");
    }

    c.set("user", {
      id: payload.sub,
      email: payload.email,
      role: payload.role
    });

    await next();
  } catch {
    return c.json({
      success: false,
      error: {
        code: "INVALID_TOKEN",
        message: "Your authentication token is invalid or expired"
      }
    }, 401);
  }
};
