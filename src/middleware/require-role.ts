
import type { MiddlewareHandler } from "hono";

type UserRole = "admin" | "staff" | "developer";

export function requireRole(
  ...allowedRoles: UserRole[]
): MiddlewareHandler {
  return async (c, next) => {
    const user = c.get("user");

    if (!user || !allowedRoles.includes(user.role)) {
      return c.json(
        {
          success: false,
          error: {
            code: "FORBIDDEN",
            message: "You do not have permission to access this resource"
          }
        },
        403
      );
    }

    await next();
  };
}
