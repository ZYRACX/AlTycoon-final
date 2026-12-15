import { describe, expect, it, jest } from "@jest/globals";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { AuditService } from "../audit.service";
import type { GameConfigService } from "../config/game-config.service";
import type { EquipmentService } from "../equipment/equipment.service";
import type { InventoryService } from "../inventory/inventory.service";
import { LevelingService } from "../leveling/leveling.service";
import { PlayersService } from "./players.service";

type Fn = ReturnType<typeof jest.fn>;

const NOW = new Date("2026-12-15T10:00:00.000Z");
const WOODEN = {
  id: "wooden_pickaxe",
  name: "Wooden Pickaxe",
  description: "",
  price: 0,
  miningMultiplier: 1,
  requiredLevel: 1,
  isActive: true,
  createdAt: NOW,
  updatedAt: NOW,
};
const PLAYER = {
  id: "p1",
  discordId: "123456789",
  username: "miner",
  displayName: "Miner",
  money: 100,
  xp: 0,
  level: 1,
  currentEquipmentId: "wooden_pickaxe",
  bannedAt: null,
  banReason: null,
  lastActiveAt: NOW,
  createdAt: NOW,
  updatedAt: NOW,
  currentEquipment: WOODEN,
  stats: {
    playerId: "p1",
    totalMined: 0,
    totalItemsCollected: 0,
    totalMoneyEarned: 100,
    totalMoneySpent: 0,
    createdAt: NOW,
    updatedAt: NOW,
  },
};

function makeService(parts: {
  existing?: unknown;
  create?: Fn;
  update?: Fn;
  transactionCreate?: Fn;
  findUniqueAfterCreate?: unknown;
}) {
  const tx = {
    player: {
      create:
        parts.create ??
        jest.fn(async () => {
          throw Object.assign(new Error("unique"), { code: "P2002" });
        }),
      update: parts.update ?? jest.fn(async () => PLAYER),
    },
    transaction: { create: parts.transactionCreate ?? jest.fn(async () => ({})) },
  };
  const prisma = {
    player: {
      findUnique: jest.fn(async () =>
        parts.existing !== undefined ? parts.existing : parts.findUniqueAfterCreate ?? parts.existing ?? null,
      ),
      findUniqueOrThrow: jest.fn(async () => parts.findUniqueAfterCreate ?? PLAYER),
      update: parts.update ?? jest.fn(async () => PLAYER),
    },
    equipment: { findUnique: jest.fn(async () => WOODEN) },
    $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const config = {
    getSettings: jest.fn(async () => ({
      startingMoney: 100,
      miningCooldownSeconds: 30,
      miningXp: 10,
      xpPerLevelBase: 100,
      inventoryCapacity: 100,
      sellMultiplier: 1,
      shopEnabled: true,
    })),
  };
  const service = new PlayersService(
    prisma as unknown as PrismaService,
    config as unknown as GameConfigService,
    new LevelingService(),
    {} as InventoryService,
    {} as EquipmentService,
    { record: jest.fn() } as unknown as AuditService,
  );
  return { service, prisma, tx };
}

describe("PlayersService.findOrCreateByDiscord", () => {
  it("creates a player with starting money, wooden pickaxe and registration transaction", async () => {
    const create = jest.fn(async () => PLAYER);
    const transactionCreate = jest.fn(async () => ({}));
    const { service, tx } = makeService({ create, transactionCreate });

    const result = await service.findOrCreateByDiscord("123456789", "miner", "Miner", NOW);

    expect(result.created).toBe(true);
    const createCalls = create.mock.calls as unknown as [{ data: Record<string, unknown> }][];
    const data = createCalls[0]?.[0]?.data ?? {};
    expect(data.money).toBe(100);
    expect(data.xp).toBe(0);
    expect(data.level).toBe(1);
    expect(data.currentEquipmentId).toBe("wooden_pickaxe");
    expect(data.discordId).toBe("123456789");

    const txCalls = transactionCreate.mock.calls as unknown as [
      { data: { type: string; amount: number; balanceAfter: number } },
    ][];
    expect(txCalls[0]?.[0]?.data.type).toBe("REGISTRATION");
    expect(txCalls[0]?.[0]?.data.amount).toBe(100);
    expect(txCalls[0]?.[0]?.data.balanceAfter).toBe(100);
    expect(tx.player.create).toHaveBeenCalledTimes(1);
  });

  it("returns the existing global account and touches the activity time", async () => {
    const update = jest.fn(async () => PLAYER);
    const { service } = makeService({ existing: PLAYER, update });

    const result = await service.findOrCreateByDiscord("123456789", "miner", "Miner", NOW);

    expect(result.created).toBe(false);
    expect(update).toHaveBeenCalledTimes(1);
    const calls = update.mock.calls as unknown as [{ data: { lastActiveAt: Date } }][];
    expect(calls[0]?.[0]?.data.lastActiveAt).toBe(NOW);
  });

  it("returns the winner when two first commands arrive at the same time", async () => {
    const create = jest.fn(async () => {
      throw Object.assign(new Error("unique"), { code: "P2002" });
    });
    const { service } = makeService({ existing: null, create, findUniqueAfterCreate: PLAYER });

    const result = await service.findOrCreateByDiscord("123456789", "miner", "Miner", NOW);

    expect(result.created).toBe(false);
    expect(result.player.id).toBe("p1");
  });
});
