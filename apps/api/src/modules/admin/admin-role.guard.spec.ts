import { describe, expect, it, jest } from "@jest/globals";
import type { ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { AppError } from "../../common/errors/app-error";
import type { AdminRequest } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

function makeGuard(roles: string[] | undefined): AdminRoleGuard {
  const reflector = {
    getAllAndOverride: jest.fn(() => roles),
  };
  return new AdminRoleGuard(reflector as unknown as Reflector);
}

function makeContext(role: AdminRequest["admin"]["role"] | undefined): ExecutionContext {
  const request = { admin: role ? { id: "a1", username: "owner", role } : undefined };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
}

async function catchError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("AdminRoleGuard", () => {
  it("allows a route with no role restriction", () => {
    const guard = makeGuard(undefined);
    expect(guard.canActivate(makeContext("VIEWER"))).toBe(true);
  });

  it("allows a role in the list", () => {
    const guard = makeGuard(["OWNER", "ADMINISTRATOR"]);
    expect(guard.canActivate(makeContext("ADMINISTRATOR"))).toBe(true);
  });

  it("refuses a viewer on a write route", async () => {
    const guard = makeGuard(["OWNER", "ADMINISTRATOR"]);
    const error = await catchError(() =>
      Promise.resolve().then(() => guard.canActivate(makeContext("VIEWER"))),
    );
    expect((error as AppError).code).toBe("NOT_ALLOWED");
  });

  it("refuses a moderator on a balance route", async () => {
    const guard = makeGuard(["OWNER", "ADMINISTRATOR"]);
    const error = await catchError(() =>
      Promise.resolve().then(() => guard.canActivate(makeContext("MODERATOR"))),
    );
    expect((error as AppError).status).toBe(403);
  });
});
