import { describe, expect, it, jest } from "@jest/globals";
import { type ExecutionContext } from "@nestjs/common";
import { AppError } from "../../common/errors/app-error";
import type { PrismaService } from "../../prisma/prisma.service";
import { JwtAuthGuard, type AuthRequest } from "./jwt-auth.guard";
import type { AuthUser, TokenService } from "./token.service";

type Fn = ReturnType<typeof jest.fn>;

function makeGuard(verifyAccessToken: Fn, findUser: Fn = jest.fn(async () => ({ bannedAt: null }))) {
  return new JwtAuthGuard(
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

describe("JwtAuthGuard", () => {
  it("puts the user from the token on the request", async () => {
    const user: AuthUser = { userId: "user-1", isGuest: false };
    const guard = makeGuard(jest.fn(async () => user));
    const request: Partial<AuthRequest> = { headers: { authorization: "Bearer good-token" } };

    await expect(guard.canActivate(makeContext(request))).resolves.toBe(true);
    expect(request.user).toEqual(user);
  });

  it("rejects a request with no token", async () => {
    const guard = makeGuard(jest.fn(async () => ({ userId: "x", isGuest: false })));
    const error = await catchError(() => guard.canActivate(makeContext({ headers: {} })));

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("UNAUTHENTICATED");
    expect((error as AppError).status).toBe(401);
  });

  it("rejects a token that is not a bearer token", async () => {
    const guard = makeGuard(jest.fn(async () => ({ userId: "x", isGuest: false })));
    const error = await catchError(() =>
      guard.canActivate(makeContext({ headers: { authorization: "Basic abc" } })),
    );

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });

  it("passes the token error to the caller", async () => {
    const guard = makeGuard(
      jest.fn(async () => {
        throw new AppError("TOKEN_EXPIRED");
      }),
    );
    const error = await catchError(() =>
      guard.canActivate(makeContext({ headers: { authorization: "Bearer old" } })),
    );

    expect((error as AppError).code).toBe("TOKEN_EXPIRED");
  });

  it("refuses a banned user even with a good token", async () => {
    const guard = makeGuard(
      jest.fn(async () => ({ userId: "user-1", isGuest: false })),
      jest.fn(async () => ({ bannedAt: new Date() })),
    );
    const error = await catchError(() =>
      guard.canActivate(makeContext({ headers: { authorization: "Bearer good-token" } })),
    );

    expect((error as AppError).code).toBe("ACCOUNT_BANNED");
    expect((error as AppError).status).toBe(403);
  });

  it("refuses a token for a user that is gone", async () => {
    const guard = makeGuard(
      jest.fn(async () => ({ userId: "gone", isGuest: false })),
      jest.fn(async () => null),
    );
    const error = await catchError(() =>
      guard.canActivate(makeContext({ headers: { authorization: "Bearer good-token" } })),
    );

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });
});
