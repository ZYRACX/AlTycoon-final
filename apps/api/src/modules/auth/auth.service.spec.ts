import { describe, expect, it, jest } from "@jest/globals";
import { LOGIN_MAX_FAILURES } from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { hashPassword } from "../../common/password";
import type { PrismaService } from "../../prisma/prisma.service";
import { AuthService } from "./auth.service";
import type { TokenService } from "./token.service";

type Fn = ReturnType<typeof jest.fn>;

const REGISTERED = {
  id: "user-1",
  username: "ann",
  displayName: "ann",
  isGuest: false,
  isAdmin: false,
  bannedAt: null,
  passwordHash: "",
};

function makeService(prisma: Record<string, unknown>) {
  const tokens = {
    createSession: jest.fn(async () => ({ refreshToken: "refresh-token" })),
    createAccessToken: jest.fn(async () => "access-token"),
    hashToken: jest.fn((token: string) => `hash:${token}`),
    verifyRefreshToken: jest.fn(async () => ({ userId: "user-1", sessionId: "s-1" })),
  };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    tokens as unknown as TokenService,
  );
  return { service, tokens };
}

function makePrisma(parts: {
  findUser?: Fn;
  createUser?: Fn;
  updateUser?: Fn;
  findSession?: Fn;
  createSession?: Fn;
  updateSession?: Fn;
  updateSessions?: Fn;
}) {
  const prisma: Record<string, unknown> = {
    $queryRaw: jest.fn(async () => []),
    user: {
      findUnique: parts.findUser ?? jest.fn(async () => null),
      create: parts.createUser ?? jest.fn(async () => REGISTERED),
      update: parts.updateUser ?? jest.fn(async () => REGISTERED),
    },
    session: {
      create: parts.createSession ?? jest.fn(async () => ({})),
      findUnique: parts.findSession ?? jest.fn(async () => null),
      update: parts.updateSession ?? jest.fn(async () => ({})),
      updateMany: parts.updateSessions ?? jest.fn(async () => ({ count: 1 })),
    },
  };
  prisma.$transaction = jest.fn(async (arg: unknown) => {
    if (typeof arg === "function") return (arg as (tx: unknown) => Promise<unknown>)(prisma);
    return Promise.all(arg as Promise<unknown>[]);
  });
  return prisma;
}

async function catchError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("AuthService.register", () => {
  it("creates the user with a hash and returns a session", async () => {
    const createUser = jest.fn(async () => REGISTERED);
    const { service, tokens } = makeService(makePrisma({ createUser }));

    const result = await service.register({ username: "ann", password: "long-password-1" });

    const calls = createUser.mock.calls as unknown as [{ data: Record<string, unknown> }][];
    const data = calls[0]?.[0]?.data ?? {};
    expect(data.username).toBe("ann");
    expect(data.displayName).toBe("ann");
    expect(data.isGuest).toBe(false);
    expect(String(data.passwordHash).startsWith("scrypt$")).toBe(true);
    expect(String(data.passwordHash)).not.toContain("long-password-1");

    expect(result.accessToken).toBe("access-token");
    expect(result.refreshToken).toBe("refresh-token");
    expect(result.expiresIn).toBe(900);
    expect(tokens.createSession).toHaveBeenCalledTimes(1);
    expect(result.user).toEqual({
      id: "user-1",
      username: "ann",
      displayName: "ann",
      isGuest: false,
      isAdmin: false,
    });
    expect(result.user).not.toHaveProperty("passwordHash");
  });

  it("rejects a username that is already used", async () => {
    const createUser = jest.fn(async () => REGISTERED);
    const { service } = makeService(
      makePrisma({ findUser: jest.fn(async () => REGISTERED), createUser }),
    );

    const error = await catchError(() =>
      service.register({ username: "ann", password: "long-password-1" }),
    );

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
    expect((error as AppError).status).toBe(401);
    expect((error as AppError).message).toBe("The username or password is not correct.");
    expect(createUser).not.toHaveBeenCalled();
  });

  it("rejects a username taken by a request that arrived at the same time", async () => {
    const createUser = jest.fn(async () => {
      throw Object.assign(new Error("unique"), { code: "P2002" });
    });
    const { service } = makeService(makePrisma({ createUser }));

    const error = await catchError(() =>
      service.register({ username: "ann", password: "long-password-1" }),
    );

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });

  it("does not hide a database error that is not a unique violation", async () => {
    const createUser = jest.fn(async () => {
      throw new Error("connection lost");
    });
    const { service } = makeService(makePrisma({ createUser }));

    const error = await catchError(() =>
      service.register({ username: "ann", password: "long-password-1" }),
    );

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("connection lost");
  });
});

describe("AuthService.login", () => {
  it("accepts the right password and returns a session", async () => {
    const passwordHash = await hashPassword("long-password-1");
    const { service } = makeService(
      makePrisma({ findUser: jest.fn(async () => ({ ...REGISTERED, passwordHash })) }),
    );

    const result = await service.login({ username: "ann", password: "long-password-1" });

    expect(result.user.username).toBe("ann");
    expect(result.accessToken).toBe("access-token");
  });

  it("writes the login time", async () => {
    const passwordHash = await hashPassword("long-password-1");
    const updateUser = jest.fn(async () => REGISTERED);
    const { service } = makeService(
      makePrisma({ findUser: jest.fn(async () => ({ ...REGISTERED, passwordHash })), updateUser }),
    );

    await service.login({ username: "ann", password: "long-password-1" });

    expect(updateUser).toHaveBeenCalledTimes(1);
    const calls = updateUser.mock.calls as unknown as [{ data: { lastLoginAt: Date } }][];
    expect(calls[0]?.[0]?.data.lastLoginAt).toBeInstanceOf(Date);
  });

  it("rejects a banned account even with the right password", async () => {
    const passwordHash = await hashPassword("long-password-1");
    const updateUser = jest.fn(async () => REGISTERED);
    const { service } = makeService(
      makePrisma({
        findUser: jest.fn(async () => ({ ...REGISTERED, passwordHash, bannedAt: new Date() })),
        updateUser,
      }),
    );

    const error = await catchError(() => service.login({ username: "ann", password: "long-password-1" }));

    expect((error as AppError).code).toBe("ACCOUNT_BANNED");
    expect((error as AppError).status).toBe(403);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("rejects a wrong password with one generic message", async () => {
    const passwordHash = await hashPassword("long-password-1");
    const { service } = makeService(
      makePrisma({ findUser: jest.fn(async () => ({ ...REGISTERED, passwordHash })) }),
    );

    const error = await catchError(() => service.login({ username: "ann", password: "wrong-one-x" }));

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
    expect((error as AppError).status).toBe(401);
    expect((error as AppError).message).toBe("The username or password is not correct.");
  });

  it("rejects an unknown username with the same message", async () => {
    const { service } = makeService(makePrisma({ findUser: jest.fn(async () => null) }));

    const error = await catchError(() => service.login({ username: "nobody", password: "long-password-1" }));

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
    expect((error as AppError).message).toBe("The username or password is not correct.");
  });

  it("locks a username after too many failures and sends a wait time", async () => {
    const { service } = makeService(makePrisma({ findUser: jest.fn(async () => null) }));

    for (let i = 0; i < LOGIN_MAX_FAILURES; i += 1) {
      await catchError(() => service.login({ username: "ann", password: "wrong-password-1" }));
    }
    const error = await catchError(() =>
      service.login({ username: "ann", password: "wrong-password-1" }),
    );

    expect((error as AppError).code).toBe("RATE_LIMITED");
    expect((error as AppError).status).toBe(429);
    expect((error as AppError).retryAfterS).toBeGreaterThan(0);
  });

  it("counts each username alone", async () => {
    const { service } = makeService(makePrisma({ findUser: jest.fn(async () => null) }));

    for (let i = 0; i < LOGIN_MAX_FAILURES; i += 1) {
      await catchError(() => service.login({ username: "ann", password: "wrong-password-1" }));
    }
    const error = await catchError(() =>
      service.login({ username: "bob", password: "wrong-password-1" }),
    );

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });

  it("rejects a guest, who has no password", async () => {
    const { service } = makeService(
      makePrisma({ findUser: jest.fn(async () => ({ ...REGISTERED, username: null, isGuest: true })) }),
    );

    const error = await catchError(() => service.login({ username: "ann", password: "long-password-1" }));

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });
});

describe("AuthService.refresh", () => {
  it("conditionally revokes the old session and starts a new one in one transaction", async () => {
    const updateSessions = jest.fn(async () => ({ count: 1 }));
    const prisma = makePrisma({
      findSession: jest.fn(async () => ({
        id: "s-1",
        userId: "user-1",
        revokedAt: null,
        startedAt: new Date(Date.now() - 60_000),
        expiresAt: new Date(Date.now() + 60_000),
        user: REGISTERED,
      })),
      updateSessions,
    });
    const { service, tokens } = makeService(prisma);

    const result = await service.refresh("old-refresh-token");

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(updateSessions).toHaveBeenCalledTimes(1);
    const calls = updateSessions.mock.calls as unknown as [
      { where: { id: string; revokedAt: null; expiresAt: unknown }; data: { revokedAt: Date } },
    ][];
    const call = calls[0]?.[0];
    expect(call?.where.id).toBe("s-1");
    expect(call?.where.revokedAt).toBeNull();
    expect(call?.where.expiresAt).toBeDefined();
    expect(call?.data.revokedAt).toBeInstanceOf(Date);
    expect(result.refreshToken).toBe("refresh-token");
    expect(tokens.createSession).toHaveBeenCalledWith(
      "user-1",
      false,
      expect.any(Date),
      expect.anything(),
    );
  });

  it("rejects a concurrent refresh that loses the consume race", async () => {
    const { service } = makeService(
      makePrisma({
        findSession: jest.fn(async () => ({
          id: "s-1",
          userId: "user-1",
          revokedAt: null,
          startedAt: new Date(Date.now() - 60_000),
          expiresAt: new Date(Date.now() + 60_000),
          user: REGISTERED,
        })),
        updateSessions: jest.fn(async () => ({ count: 0 })),
      }),
    );

    const error = await catchError(() => service.refresh("old-refresh-token"));

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });

  it("rejects a banned account during refresh", async () => {
    const { service } = makeService(
      makePrisma({
        findSession: jest.fn(async () => ({
          id: "s-1",
          userId: "user-1",
          revokedAt: null,
          startedAt: new Date(Date.now() - 60_000),
          expiresAt: new Date(Date.now() + 60_000),
          user: { ...REGISTERED, bannedAt: new Date() },
        })),
      }),
    );

    const error = await catchError(() => service.refresh("old-refresh-token"));

    expect((error as AppError).code).toBe("ACCOUNT_BANNED");
  });

  it("rejects a missing cookie", async () => {
    const { service } = makeService(makePrisma({}));

    const error = await catchError(() => service.refresh(null));

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });

  it("rejects a revoked session", async () => {
    const { service } = makeService(
      makePrisma({
        findSession: jest.fn(async () => ({
          id: "s-1",
          userId: "user-1",
          revokedAt: new Date(),
          startedAt: new Date(),
          expiresAt: new Date(Date.now() + 60_000),
          user: REGISTERED,
        })),
      }),
    );

    const error = await catchError(() => service.refresh("old-refresh-token"));

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });

  it("rejects a session that is older than the absolute lifetime", async () => {
    const updateSessions = jest.fn(async () => ({ count: 1 }));
    const { service } = makeService(
      makePrisma({
        findSession: jest.fn(async () => ({
          id: "s-1",
          userId: "user-1",
          revokedAt: null,
          // 31 days old: SESSION_ABSOLUTE_TTL_S is 30 days.
          startedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000),
          expiresAt: new Date(Date.now() + 60_000),
          user: REGISTERED,
        })),
        updateSessions,
      }),
    );

    const error = await catchError(() => service.refresh("old-refresh-token"));

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
    expect(updateSessions).toHaveBeenCalledTimes(1);
  });

  it("rejects an expired session", async () => {
    const { service } = makeService(
      makePrisma({
        findSession: jest.fn(async () => ({
          id: "s-1",
          userId: "user-1",
          revokedAt: null,
          startedAt: new Date(),
          expiresAt: new Date(Date.now() - 1_000),
          user: REGISTERED,
        })),
      }),
    );

    const error = await catchError(() => service.refresh("old-refresh-token"));

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });
});

describe("AuthService.logout and me", () => {
  it("revokes the session of the cookie", async () => {
    const updateSession = jest.fn(async () => ({}));
    const { service } = makeService(
      makePrisma({
        findSession: jest.fn(async () => ({ id: "s-1", revokedAt: null })),
        updateSession,
      }),
    );

    await service.logout("refresh-token");

    expect(updateSession).toHaveBeenCalledTimes(1);
  });

  it("does nothing without a cookie", async () => {
    const updateSession = jest.fn(async () => ({}));
    const { service } = makeService(makePrisma({ updateSession }));

    await service.logout(null);

    expect(updateSession).not.toHaveBeenCalled();
  });

  it("returns the view of the current user", async () => {
    const { service } = makeService(makePrisma({ findUser: jest.fn(async () => REGISTERED) }));

    await expect(service.me("user-1")).resolves.toEqual({
      id: "user-1",
      username: "ann",
      displayName: "ann",
      isGuest: false,
      isAdmin: false,
    });
  });

  it("rejects a token for a user that is gone", async () => {
    const { service } = makeService(makePrisma({ findUser: jest.fn(async () => null) }));

    const error = await catchError(() => service.me("gone"));

    expect((error as AppError).code).toBe("UNAUTHENTICATED");
  });
});
