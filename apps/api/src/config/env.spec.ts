import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { DEV_WEB_ORIGIN } from "@tycoon/shared";
import { validateEnv } from "./env";

const SECRET = "x".repeat(32);

function spyOnWarn() {
  return jest.spyOn(console, "warn").mockImplementation(() => {});
}

let warn: ReturnType<typeof spyOnWarn>;

beforeEach(() => {
  warn = spyOnWarn();
});

afterEach(() => {
  warn.mockRestore();
});

describe("validateEnv", () => {
  it("uses the shared defaults when nothing is set", () => {
    const env = validateEnv({});

    expect(env.NODE_ENV).toBe("development");
    expect(env.API_PORT).toBe(3000);
    expect(env.CORS_ORIGIN).toBe(DEV_WEB_ORIGIN);
    expect(env.LOG_LEVEL).toBe("info");
    expect(env.DATABASE_URL).toBeUndefined();
  });

  it("warns, but does not fail, when DATABASE_URL is missing", () => {
    expect(() => validateEnv({})).not.toThrow();
    expect(warn).toHaveBeenCalled();
  });

  it("stays quiet when DATABASE_URL is set", () => {
    validateEnv({ DATABASE_URL: "postgres://tycoon:tycoon@127.0.0.1:5432/tycoon" });

    expect(warn).not.toHaveBeenCalled();
  });

  it("reads numbers given as strings", () => {
    expect(validateEnv({ API_PORT: "4000" }).API_PORT).toBe(4000);
  });

  it("fails on a bad port", () => {
    expect(() => validateEnv({ API_PORT: "abc" })).toThrow(/Invalid environment/);
    expect(() => validateEnv({ API_PORT: "-1" })).toThrow(/API_PORT/);
  });

  it("fails on a CORS origin that is not a url", () => {
    expect(() => validateEnv({ CORS_ORIGIN: "not-a-url" })).toThrow(/CORS_ORIGIN/);
  });

  it("requires the secrets in production", () => {
    expect(() => validateEnv({ NODE_ENV: "production" })).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ NODE_ENV: "production", DATABASE_URL: "postgres://x/y" })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
  });

  it("rejects a short secret in production", () => {
    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgres://x/y",
        JWT_ACCESS_SECRET: "short",
        JWT_REFRESH_SECRET: SECRET,
      }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it("accepts a full production environment", () => {
    const env = validateEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://x/y",
      JWT_ACCESS_SECRET: SECRET,
      JWT_REFRESH_SECRET: SECRET,
    });

    expect(env.NODE_ENV).toBe("production");
    expect(warn).not.toHaveBeenCalled();
  });
});
