import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export type BotConfig = {
  token: string;
  applicationId: string | null;
  apiUrl: string;
  apiSecret: string;
};

const ENV_KEYS = new Set([
  "DISCORD_BOT_TOKEN",
  "DISCORD_APPLICATION_ID",
  "API_URL",
  "BOT_API_SECRET",
]);

// Reads apps/discord-bot/.env without a dependency. Values already set in the
// process environment win, so hosting panels can inject them.
function loadDotEnv(): void {
  const file = resolve(__dirname, "..", ".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    let trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed.startsWith("export ")) trimmed = trimmed.slice(7).trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!ENV_KEYS.has(key)) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

export function loadConfig(): BotConfig {
  loadDotEnv();
  const token = process.env.DISCORD_BOT_TOKEN?.trim() ?? "";
  const applicationId = process.env.DISCORD_APPLICATION_ID?.trim() || null;
  const apiUrl = (process.env.API_URL?.trim() || "http://127.0.0.1:3000").replace(/\/+$/, "");
  const apiSecret = process.env.BOT_API_SECRET?.trim() ?? "";

  if (!token) {
    throw new Error(
      "DISCORD_BOT_TOKEN is missing. Put it in apps/discord-bot/.env (see .env.example).",
    );
  }
  if (!apiSecret) {
    throw new Error(
      "BOT_API_SECRET is missing. Use the same value in apps/api/.env and apps/discord-bot/.env.",
    );
  }
  if (applicationId && !/^\d+$/.test(applicationId)) {
    throw new Error("DISCORD_APPLICATION_ID must be a numeric application id.");
  }
  let parsedApiUrl: URL;
  try {
    parsedApiUrl = new URL(apiUrl);
  } catch {
    throw new Error("API_URL must be a full http:// or https:// address.");
  }
  if (parsedApiUrl.protocol !== "http:" && parsedApiUrl.protocol !== "https:") {
    throw new Error("API_URL must use http:// or https://.");
  }
  const localHosts = new Set(["localhost", "127.0.0.1", "::1", "api"]);
  if (parsedApiUrl.protocol === "http:" && !localHosts.has(parsedApiUrl.hostname)) {
    throw new Error("API_URL must use HTTPS unless it points to a local host.");
  }

  return { token, applicationId, apiUrl, apiSecret };
}
