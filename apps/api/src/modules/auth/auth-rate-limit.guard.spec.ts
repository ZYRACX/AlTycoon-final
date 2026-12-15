import { describe, expect, it } from "@jest/globals";
import { type ExecutionContext } from "@nestjs/common";
import { AUTH_RATE_PER_MIN } from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { AuthRateLimitGuard } from "./auth-rate-limit.guard";

function makeContext(ip: string): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ ip }) }),
  } as unknown as ExecutionContext;
}

async function catchError(run: () => unknown): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("AuthRateLimitGuard", () => {
  it("allows the first requests of an address", () => {
    const guard = new AuthRateLimitGuard();

    for (let i = 0; i < AUTH_RATE_PER_MIN; i += 1) {
      expect(guard.canActivate(makeContext("10.0.0.1"))).toBe(true);
    }
  });

  it("refuses the next request and sends a retry time", async () => {
    const guard = new AuthRateLimitGuard();
    for (let i = 0; i < AUTH_RATE_PER_MIN; i += 1) guard.canActivate(makeContext("10.0.0.2"));

    const error = await catchError(() => guard.canActivate(makeContext("10.0.0.2")));

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("RATE_LIMITED");
    expect((error as AppError).status).toBe(429);
    expect((error as AppError).retryAfterS).toBeGreaterThan(0);
  });

  it("counts each address alone", async () => {
    const guard = new AuthRateLimitGuard();
    for (let i = 0; i < AUTH_RATE_PER_MIN; i += 1) guard.canActivate(makeContext("10.0.0.3"));

    await expect(catchError(() => guard.canActivate(makeContext("10.0.0.3")))).resolves.toBeInstanceOf(
      AppError,
    );
    expect(guard.canActivate(makeContext("10.0.0.4"))).toBe(true);
  });
});
