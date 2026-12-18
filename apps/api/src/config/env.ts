import { z } from "zod";
import { API_PORT, DEV_WEB_ORIGIN } from "@tycoon/shared";

// Names come from docs/constants.md §7.
export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_HOST: z.string().min(1).default("127.0.0.1"),
    API_PORT: z.coerce.number().int().positive().default(API_PORT),
    DATABASE_URL: z.string().min(1).optional(),
    JWT_ACCESS_SECRET: z.string().min(32).optional(),
    JWT_REFRESH_SECRET: z.string().min(32).optional(),
    CORS_ORIGIN: z.string().url().default(DEV_WEB_ORIGIN),
    // Express "trust proxy" value. Only hosts in this list may set the client
    // address with X-Forwarded-For. Default: loopback only (the Vite proxy).
    TRUST_PROXY: z.string().trim().default("loopback"),
    LOG_LEVEL: z.enum(["error", "warn", "info", "debug"]).default("info"),
    // Shared secret for the separate Discord bot app. It stays off when empty.
    BOT_API_SECRET: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.string().min(16).optional(),
    ),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== "production") return;
    for (const key of ["DATABASE_URL", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"] as const) {
      if (!env[key]) {
        ctx.addIssue({ code: "custom", path: [key], message: `${key} is required in production` });
      }
    }
  });

export type Env = z.infer<typeof EnvSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const rows = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment:\n${rows.join("\n")}`);
  }
  if (!parsed.data.DATABASE_URL) {
    // Not an error: the api boots, and GET /health answers 503 until it is set.
    console.warn("[config] DATABASE_URL is not set. The database is unreachable.");
  }
  return parsed.data;
}
