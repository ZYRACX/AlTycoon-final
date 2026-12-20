import { describe, expect, it, jest } from "@jest/globals";
import type { PrismaService } from "../../prisma/prisma.service";
import { SystemAnalysisService } from "./system-analysis.service";

type Fn = ReturnType<typeof jest.fn>;

function makeService(parts: { findMany?: Fn; count?: Fn }) {
  const prisma = {
    playerActivityLog: {
      findMany: parts.findMany ?? jest.fn(async () => []),
      count: parts.count ?? jest.fn(async () => 0),
    },
  };
  return new SystemAnalysisService(prisma as unknown as PrismaService);
}

describe("SystemAnalysisService.activity", () => {
  it("filters by action and summarizes items, players and XP", async () => {
    const findMany = jest.fn(async (args: { select?: unknown }) =>
      args.select
        ? [
            { playerId: "p-1", xp: 100, items: [{ itemId: "stone", itemName: "Stone", emojiName: "stone", quantity: 4 }] },
            { playerId: "p-2", xp: 100, items: [{ itemId: "stone", itemName: "Stone", emojiName: "stone", quantity: 6 }] },
          ]
        : [
            {
              id: "a-1",
              playerId: "p-1",
              action: "EXPLORATION",
              xp: 100,
              items: [{ itemId: "stone", itemName: "Stone", emojiName: "stone", quantity: 4 }],
              createdAt: new Date("2026-12-20T09:00:00.000Z"),
              player: { username: null, displayName: "Bob" },
            },
          ],
    );
    const service = makeService({ findMany, count: jest.fn(async () => 2) });

    const result = await service.activity({ action: "EXPLORATION", page: 1, pageSize: 25 });

    const calls = findMany.mock.calls as unknown as [{ where: { action: string } }][];
    expect(calls[0]?.[0].where).toEqual({ action: "EXPLORATION" });
    expect(calls[1]?.[0].where).toEqual({ action: "EXPLORATION" });
    expect(result.action).toBe("EXPLORATION");
    expect(result.summary).toEqual({
      totalActions: 2,
      players: 2,
      itemsCollected: 10,
      xpEarned: 200,
      byItem: [{ itemId: "stone", itemName: "Stone", emojiName: "stone", quantity: 10, actions: 2 }],
    });
    expect(result.items[0]).toMatchObject({ id: "a-1", playerName: "Bob", xp: 100 });
    expect(result.total).toBe(2);
    expect(result.totalPages).toBe(1);
  });

  it("handles an empty activity log", async () => {
    const service = makeService({});

    const result = await service.activity({ action: "MINING", page: 1, pageSize: 25 });

    expect(result.items).toEqual([]);
    expect(result.summary.totalActions).toBe(0);
    expect(result.summary.byItem).toEqual([]);
    expect(result.totalPages).toBe(1);
  });
});
