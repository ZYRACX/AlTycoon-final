import { describe, expect, it, jest } from "@jest/globals";
import { BadRequestException, HttpException, type ArgumentsHost } from "@nestjs/common";
import { DEFAULT_ERROR_MESSAGE } from "@tycoon/shared";
import { AppError } from "../errors/app-error";
import { AllExceptionsFilter } from "./all-exceptions.filter";

type Body = Record<string, unknown>;
type Fn = ReturnType<typeof jest.fn>;

function makeHost(): { host: ArgumentsHost; status: Fn; json: Fn; setHeader: Fn } {
  const json = jest.fn();
  const status = jest.fn();
  const setHeader = jest.fn();
  const response = { status, json, setHeader };
  status.mockReturnValue(response);
  const host = {
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;
  return { host, status, json, setHeader };
}

function run(exception: unknown): { status: unknown; body: Body; headers: Record<string, string> } {
  const { host, status, json, setHeader } = makeHost();
  new AllExceptionsFilter().catch(exception, host);
  const headers = Object.fromEntries(
    (setHeader.mock.calls as unknown as [string, string][]).map(([name, value]) => [name, value]),
  );
  return { status: status.mock.calls[0]?.[0], body: json.mock.calls[0]?.[0] as Body, headers };
}

describe("AllExceptionsFilter", () => {
  it("writes an AppError with code, message and details", () => {
    const result = run(
      new AppError("STALE_REVISION", "Your state is out of date. Read it again.", { a: 1 }),
    );

    expect(result.status).toBe(409);
    expect(result.body).toEqual({
      code: "STALE_REVISION",
      message: "Your state is out of date. Read it again.",
      details: { a: 1 },
    });
  });

  it("leaves out details when the AppError has none", () => {
    const result = run(new AppError("UNAVAILABLE"));

    expect(result.status).toBe(503);
    expect(result.body).toEqual({
      code: "UNAVAILABLE",
      message: DEFAULT_ERROR_MESSAGE.UNAVAILABLE,
    });
    expect("details" in result.body).toBe(false);
  });

  it("maps a 400 HttpException to VALIDATION_FAILED with a fixed message", () => {
    const result = run(new BadRequestException("Cannot GET /api/v1/secret"));

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      code: "VALIDATION_FAILED",
      message: DEFAULT_ERROR_MESSAGE.VALIDATION_FAILED,
    });
    // The route text must not reach the client (SECURITY_BUGS_REPORT.md L4).
    expect(JSON.stringify(result.body)).not.toContain("/api/v1/secret");
  });

  it("maps a 429 HttpException to RATE_LIMITED", () => {
    const result = run(new HttpException("Too many requests.", 429));

    expect(result.status).toBe(429);
    expect(result.body.code).toBe("RATE_LIMITED");
  });

  it("sends a Retry-After header for RATE_LIMITED with a wait time", () => {
    const result = run(
      new AppError("RATE_LIMITED", "Too many requests.", undefined, { retryAfterS: 42 }),
    );

    expect(result.status).toBe(429);
    expect(result.headers["Retry-After"]).toBe("42");
  });

  it("maps a 5xx HttpException to INTERNAL", () => {
    const result = run(new HttpException("boom", 502));

    expect(result.status).toBe(502);
    expect(result.body.code).toBe("INTERNAL");
  });

  it("hides the cause of an unknown error behind a 500 INTERNAL", () => {
    const result = run(new Error("a secret detail"));

    expect(result.status).toBe(500);
    expect(result.body).toEqual({ code: "INTERNAL", message: DEFAULT_ERROR_MESSAGE.INTERNAL });
    expect(JSON.stringify(result.body)).not.toContain("a secret detail");
  });
});
