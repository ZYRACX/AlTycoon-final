import { describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../../common/errors/app-error";
import type { PrismaService } from "../../prisma/prisma.service";
import { AdminService } from "./admin.service";

type Fn = ReturnType<typeof jest.fn>;

const TARGET_ROW = {
  id: "target-1",
  username: "bob",
  displayName: "bob",
  isGuest: false,
  isAdmin: false,
  bannedAt: null as Date | null,
  banReason: null as string | null,
  lastLoginAt: new Date("2026-12-10T08:00:00.000Z"),
  createdAt: new Date("2026-12-01T08:00:00.000Z"),
};

function makePrisma(parts: {
  findMany?: Fn;
  findUser?: Fn;
  findSessions?: Fn;
  countActions?: Fn;
  findModeration?: Fn;
  createModeration?: Fn;
  updateUser?: Fn;
  updateSessions?: Fn;
}) {
  const prisma: Record<string, unknown> = {
    $queryRaw: jest.fn(async () => []),
    user: {
      findMany: parts.findMany ?? jest.fn(async () => []),
      findUnique: parts.findUser ?? jest.fn(async () => TARGET_ROW),
      update: parts.updateUser ?? jest.fn(async () => TARGET_ROW),
    },
    session: {
      findMany: parts.findSessions ?? jest.fn(async () => []),
      updateMany: parts.updateSessions ?? jest.fn(async () => ({ count: 2 })),
    },
    actionLog: {
      count: parts.countActions ?? jest.fn(async () => 0),
    },
    moderationLog: {
      findMany: parts.findModeration ?? jest.fn(async () => []),
      create: parts.createModeration ?? jest.fn(async () => ({})),
    },
  };
  prisma.$transaction = jest.fn(async (arg: unknown) => {
    if (typeof arg === "function") return (arg as (tx: unknown) => Promise<unknown>)(prisma);
    return Promise.all(arg as Promise<unknown>[]);
  });
  return prisma;
}

function makeService(prisma: Record<string, unknown>) {
  return new AdminService(prisma as unknown as PrismaService);
}

async function catchError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("AdminService.search", () => {
  it("searches a part of the username, without case, and maps the rows", async () => {
    const findMany = jest.fn(async () => [TARGET_ROW]);
    const service = makeService(makePrisma({ findMany }));

    const users = await service.search("BO", 20);

    const calls = findMany.mock.calls as unknown as [
      { where: { username: { contains: string; mode: string } }; take: number },
    ][];
    expect(calls[0]?.[0]?.where.username).toEqual({ contains: "BO", mode: "insensitive" });
    expect(calls[0]?.[0]?.take).toBe(20);
    expect(users).toEqual([
      {
        id: "target-1",
        username: "bob",
        displayName: "bob",
        isGuest: false,
        isAdmin: false,
        bannedAt: null,
        lastLoginAt: "2026-12-10T08:00:00.000Z",
        createdAt: "2026-12-01T08:00:00.000Z",
      },
    ]);
  });
});

describe("AdminService.detail", () => {
  it("returns the sessions, the action count and the moderation history", async () => {
    const service = makeService(
      makePrisma({
        findSessions: jest.fn(async () => [
          {
            id: "s-1",
            createdAt: new Date("2026-12-10T08:00:00.000Z"),
            expiresAt: new Date("2026-12-17T08:00:00.000Z"),
            revokedAt: null,
          },
        ]),
        countActions: jest.fn(async () => 7),
        findModeration: jest.fn(async () => [
          {
            id: "m-1",
            action: "BAN",
            reason: "spam",
            adminUsername: "owner",
            createdAt: new Date("2026-12-10T09:00:00.000Z"),
          },
        ]),
      }),
    );

    const detail = await service.detail("target-1");

    expect(detail.sessions).toEqual([
      {
        id: "s-1",
        createdAt: "2026-12-10T08:00:00.000Z",
        expiresAt: "2026-12-17T08:00:00.000Z",
        revokedAt: null,
      },
    ]);
    expect(detail.actionCount).toBe(7);
    expect(detail.moderation[0]?.action).toBe("BAN");
    expect(detail.moderation[0]?.adminUsername).toBe("owner");
    expect(detail.user.username).toBe("bob");
  });

  it("answers NOT_FOUND for an unknown id", async () => {
    const service = makeService(makePrisma({ findUser: jest.fn(async () => null) }));

    const error = await catchError(() => service.detail("missing"));

    expect((error as AppError).code).toBe("NOT_FOUND");
    expect((error as AppError).status).toBe(404);
  });
});

describe("AdminService.ban", () => {
  it("sets the ban, stops every open session and writes the log", async () => {
    const updateUser = jest.fn(async () => TARGET_ROW);
    const updateSessions = jest.fn(async () => ({ count: 2 }));
    const createModeration = jest.fn(async () => ({}));
    const prisma = makePrisma({
      findUser: jest.fn(async () => ({ ...TARGET_ROW, isAdmin: false, bannedAt: null })),
      updateUser,
      updateSessions,
      createModeration,
    });
    const service = makeService(prisma);

    await service.ban("admin-1", "target-1", "  spam  ");

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const userCalls = updateUser.mock.calls as unknown as [
      { data: { bannedAt: Date; banReason: string } },
    ][];
    expect(userCalls[0]?.[0]?.data.bannedAt).toBeInstanceOf(Date);
    expect(userCalls[0]?.[0]?.data.banReason).toBe("spam");

    const sessionCalls = updateSessions.mock.calls as unknown as [
      { where: { userId: string; revokedAt: null }; data: { revokedAt: Date } },
    ][];
    expect(sessionCalls[0]?.[0]?.where).toEqual({ userId: "target-1", revokedAt: null });
    expect(sessionCalls[0]?.[0]?.data.revokedAt).toBeInstanceOf(Date);

    const logCalls = createModeration.mock.calls as unknown as [
      { data: { action: string; adminId: string; targetUserId: string; reason: string } },
    ][];
    expect(logCalls[0]?.[0]?.data.action).toBe("BAN");
    expect(logCalls[0]?.[0]?.data.adminId).toBe("admin-1");
    expect(logCalls[0]?.[0]?.data.targetUserId).toBe("target-1");
    expect(logCalls[0]?.[0]?.data.reason).toBe("spam");
  });

  it("does not ban an admin account", async () => {
    const updateUser = jest.fn(async () => TARGET_ROW);
    const service = makeService(
      makePrisma({ findUser: jest.fn(async () => ({ ...TARGET_ROW, isAdmin: true })), updateUser }),
    );

    const error = await catchError(() => service.ban("admin-1", "target-1"));

    expect((error as AppError).code).toBe("NOT_ALLOWED");
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("does not let an admin ban their own account", async () => {
    const updateUser = jest.fn(async () => TARGET_ROW);
    const service = makeService(makePrisma({ updateUser }));

    const error = await catchError(() => service.ban("admin-1", "admin-1"));

    expect((error as AppError).code).toBe("NOT_ALLOWED");
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("writes nothing when the user is already banned", async () => {
    const createModeration = jest.fn(async () => ({}));
    const service = makeService(
      makePrisma({
        findUser: jest.fn(async () => ({ ...TARGET_ROW, bannedAt: new Date() })),
        createModeration,
      }),
    );

    await service.ban("admin-1", "target-1");

    expect(createModeration).not.toHaveBeenCalled();
  });

  it("answers NOT_FOUND for an unknown id", async () => {
    const service = makeService(makePrisma({ findUser: jest.fn(async () => null) }));

    const error = await catchError(() => service.ban("admin-1", "missing"));

    expect((error as AppError).code).toBe("NOT_FOUND");
  });
});

describe("AdminService.unban", () => {
  it("clears the ban and writes the log", async () => {
    const updateUser = jest.fn(async () => TARGET_ROW);
    const createModeration = jest.fn(async () => ({}));
    const prisma = makePrisma({
      findUser: jest.fn(async () => ({ ...TARGET_ROW, bannedAt: new Date() })),
      updateUser,
      createModeration,
    });
    const service = makeService(prisma);

    await service.unban("admin-1", "target-1");

    const userCalls = updateUser.mock.calls as unknown as [
      { data: { bannedAt: null; banReason: null } },
    ][];
    expect(userCalls[0]?.[0]?.data).toEqual({ bannedAt: null, banReason: null });

    const logCalls = createModeration.mock.calls as unknown as [{ data: { action: string } }][];
    expect(logCalls[0]?.[0]?.data.action).toBe("UNBAN");
  });

  it("writes nothing when the user is not banned", async () => {
    const updateUser = jest.fn(async () => TARGET_ROW);
    const service = makeService(
      makePrisma({ findUser: jest.fn(async () => ({ ...TARGET_ROW, bannedAt: null })), updateUser }),
    );

    await service.unban("admin-1", "target-1");

    expect(updateUser).not.toHaveBeenCalled();
  });
});
