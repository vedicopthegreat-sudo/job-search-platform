
import { createHmac, randomBytes } from "node:crypto";

const secret = process.env.API_KEY_SECRET;

if (!secret || secret.length < 32) {
  throw new Error(
    "API_KEY_SECRET must be configured with at least 32 characters"
  );
}

export function generateApiKey(): string {
  const randomSecret = randomBytes(32).toString("base64url");
  return `jf_live_${randomSecret}`;
}

export function hashApiKey(apiKey: string): string {
  return createHmac("sha256", secret!)
    .update(apiKey)
    .digest("hex");
}

export function getApiKeyPrefix(apiKey: string): string {
  return apiKey.slice(0, 15);
}
