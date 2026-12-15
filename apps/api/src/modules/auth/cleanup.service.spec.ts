import { describe, expect, it, jest } from "@jest/globals";
import type { PrismaService } from "../../prisma/prisma.service";
import { CleanupService } from "./cleanup.service";

type Fn = ReturnType<typeof jest.fn>;
type Where = { where: Record<string, unknown> };

function makeService(deleteSessions: Fn, deleteUsers: Fn): CleanupService {
  const prisma = {
    session: { deleteMany: deleteSessions },
    user: { deleteMany: deleteUsers },
  } as unknown as PrismaService;
  return new CleanupService(prisma);
}

describe("CleanupService.runOnce", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");

  it("deletes old sessions and old guests, and reports the counts", async () => {
    const deleteSessions = jest.fn(async () => ({ count: 4 }));
    const deleteUsers = jest.fn(async () => ({ count: 2 }));
    const service = makeService(deleteSessions, deleteUsers);

    await expect(service.runOnce(now)).resolves.toEqual({ guests: 2, sessions: 4 });
  });

  it("uses a cutoff of SESSION_RETENTION_DAYS for a session", async () => {
    const deleteSessions = jest.fn(async () => ({ count: 0 }));
    const service = makeService(deleteSessions, jest.fn(async () => ({ count: 0 })));

    await service.runOnce(now);

    const calls = deleteSessions.mock.calls as unknown as [Where][];
    const expiresAt = (calls[0]?.[0]?.where.expiresAt ?? {}) as { lt?: Date };
    expect(expiresAt.lt?.toISOString()).toBe("2026-11-10T12:00:00.000Z");
  });

  it("only deletes a guest with no recent session", async () => {
    const deleteUsers = jest.fn(async () => ({ count: 0 }));
    const service = makeService(jest.fn(async () => ({ count: 0 })), deleteUsers);

    await service.runOnce(now);

    const calls = deleteUsers.mock.calls as unknown as [Where][];
    const where = calls[0]?.[0]?.where ?? {};
    expect(where.isGuest).toBe(true);
    expect(where.sessions).toEqual({ none: { createdAt: { gte: expect.any(Date) } } });
  });
});
