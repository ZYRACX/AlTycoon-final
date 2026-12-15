import { describe, expect, it, jest } from "@jest/globals";
import { type ExecutionContext } from "@nestjs/common";
import { AppError } from "../../common/errors/app-error";
import type { PrismaService } from "../../prisma/prisma.service";
import type { AuthRequest } from "../auth/jwt-auth.guard";
import type { TokenService } from "../auth/token.service";
import { AdminGuard } from "./admin.guard";

type Fn = ReturnType<typeof jest.fn>;

function makeGuard(verifyAccessToken: Fn, findUser: Fn): AdminGuard {
  return new AdminGuard(
    { verifyAccessToken } as unknown as TokenService,
    { user: { findUnique: findUser } } as unknown as PrismaService,
  );
}

function makeContext(request: Partial<AuthRequest>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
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

const TOKEN_USER = jest.fn(async () => ({ userId: "user-1", isGuest: false }));

describe("AdminGuard", () => {
  it("allows an admin", async () => {
    const guard = makeGuard(TOKEN_USER, jest.fn(async () => ({ isAdmin: true })));
    const request: Partial<AuthRequest> = { headers: { authorization: "Bearer token" } };

    await expect(guard.canActivate(makeContext(request))).resolves.toBe(true);
    expect(request.user).toEqual({ userId: "user-1", isGuest: false });
  });

  it("refuses a signed-in user who is not an admin", async () => {
    const guard = makeGuard(TOKEN_USER, jest.fn(async () => ({ isAdmin: false })));
    const error = await catchError(() =>
      guard.canActivate(makeContext({ headers: { authorization: "Bearer token" } })),
    );

    expect((error as AppError).code).toBe("NOT_ALLOWED");
    expect((error as AppError).status).toBe(403);
  });

  it("refuses a request with no token", async () => {
    const guard = makeGuard(TOKEN_USER, jest.fn(async () => ({ isAdmin: true })));
    const error = await catchError(() => guard.canActivate(makeContext({ headers: {} })));

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });

  it("refuses a banned admin", async () => {
    const guard = makeGuard(TOKEN_USER, jest.fn(async () => ({ isAdmin: true, bannedAt: new Date() })));
    const error = await catchError(() =>
      guard.canActivate(makeContext({ headers: { authorization: "Bearer token" } })),
    );

    expect((error as AppError).code).toBe("ACCOUNT_BANNED");
  });

  it("refuses a token for a user that is gone", async () => {
    const guard = makeGuard(TOKEN_USER, jest.fn(async () => null));
    const error = await catchError(() =>
      guard.canActivate(makeContext({ headers: { authorization: "Bearer token" } })),
    );

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });

  it("passes a bad token error to the caller", async () => {
    const guard = makeGuard(
      jest.fn(async () => {
        throw new AppError("TOKEN_EXPIRED");
      }),
      jest.fn(async () => ({ isAdmin: true })),
    );
    const error = await catchError(() =>
      guard.canActivate(makeContext({ headers: { authorization: "Bearer old" } })),
    );

    expect((error as AppError).code).toBe("TOKEN_EXPIRED");
  });
});
