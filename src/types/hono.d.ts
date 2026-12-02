export type AuthUser = {
  id: string;
  email: string;
  role: "admin" | "staff" | "developer";
};

declare module "hono" {
  interface ContextVariableMap {
    user: AuthUser;
  }
}

export type ApiKeyContext = {
  id: string;
  userId: string;
  rateLimitPerMinute: number;
};

declare module "hono" {
  interface ContextVariableMap {
    user: AuthUser;
    apiKey: ApiKeyContext;
  }
}
