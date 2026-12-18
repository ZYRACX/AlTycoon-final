import { describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../../../common/errors/app-error";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { CooldownsService } from "../cooldowns/cooldowns.service";
import type { GameConfigService } from "../config/game-config.service";
import type { InventoryService } from "../inventory/inventory.service";
import { LevelingService } from "../leveling/leveling.service";
import { MiningService, pickWeighted, rollYield } from "./mining.service";

type Fn = ReturnType<typeof jest.fn>;

const PLAYER = {
  id: "p1",
  discordId: "123",
  username: "miner",
  displayName: "Miner",
  money: 100,
  xp: 0,
  level: 1,
  currentEquipmentId: "stone_pickaxe",
  bannedAt: null,
  banReason: null,
  lastActiveAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  currentEquipment: {
    id: "stone_pickaxe",
    name: "Stone Pickaxe",
    description: "",
    price: 250,
    miningMultiplier: 2,
    requiredLevel: 1,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  stats: null,
};

const ITEM = {
  id: "stone",
  name: "Stone",
  description: "",
  category: "RESOURCE" as const,
  rarity: "COMMON" as const,
  sellPrice: 2,
  buyPrice: 5,
  emojiName: "stone",
  stackable: true,
  maxStack: 9999,
  isActive: true,
  obtainedFrom: ["MINING"] as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function makeTx(player: unknown = PLAYER) {
  return {
    $queryRaw: jest.fn(async () => []),
    player: {
      findUnique: jest.fn(async () => player),
      update: jest.fn(async () => ({})),
    },
    item: { findMany: jest.fn(async () => [ITEM]) },
    playerStats: { upsert: jest.fn(async () => ({ totalMined: 10 })) },
    miningOperation: { create: jest.fn(async () => ({})) },
  };
}

function makeService(
  tx: ReturnType<typeof makeTx>,
  consume: Fn = jest.fn(async () => new Date("2026-12-15T10:00:30.000Z")),
  addItemTx: Fn = jest.fn(async () => 2),
) {
  const prisma = {
    $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const config = {
    load: jest.fn(async () => ({
      settings: {
        startingMoney: 100,
        miningCooldownSeconds: 30,
        miningXp: 10,
        xpPerLevelBase: 100,
        inventoryCapacity: 100,
        sellMultiplier: 1,
        shopEnabled: true,
      },
      weights: { stone: 100 },
    })),
  };
  const cooldowns = { consume };
  const inventory = { addItemTx };
  const service = new MiningService(
    prisma as unknown as PrismaService,
    config as unknown as GameConfigService,
    cooldowns as unknown as CooldownsService,
    inventory as unknown as InventoryService,
    new LevelingService(),
  );
  return { service, consume, addItemTx };
}

async function catchError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

const NOW = new Date("2026-12-15T10:00:00.000Z");

describe("mining helpers", () => {
  it("picks the only weighted resource", () => {
    expect(pickWeighted([["stone", 1]], () => 0.99)).toBe("stone");
  });

  it("picks by weight", () => {
    expect(pickWeighted([["stone", 1], ["diamond", 9]], () => 0.5)).toBe("diamond");
    expect(pickWeighted([["stone", 1], ["diamond", 9]], () => 0.05)).toBe("stone");
  });

  it("gives one ore at 1x and three at 3x", () => {
    expect(rollYield(1, () => 0.99)).toBe(1);
    expect(rollYield(3, () => 0.99)).toBe(3);
  });

  it("gives a chance of one extra ore for a fractional multiplier", () => {
    expect(rollYield(1.2, () => 0.1)).toBe(2);
    expect(rollYield(1.2, () => 0.9)).toBe(1);
  });
});

describe("MiningService.updateConfig", () => {
  it("accepts any catalog item with a weight above zero", async () => {
    const resources = [
      { id: "stone", name: "Stone", rarity: "COMMON" as const, emojiName: "stone", isActive: true, obtainedFrom: ["MINING"] },
      { id: "scrap_metal", name: "Scrap Metal", rarity: "COMMON" as const, emojiName: "scrap_metal", isActive: true, obtainedFrom: ["MINING"] },
    ];
    const prisma = {
      item: { findMany: jest.fn(async () => resources) },
    };
    const config = {
      load: jest.fn(),
      updateMiningConfig: jest.fn(async () => ({})),
    };
    const service = new MiningService(
      prisma as unknown as PrismaService,
      config as unknown as GameConfigService,
      {} as CooldownsService,
      {} as InventoryService,
      new LevelingService(),
    );
    const actor = { id: "a1", username: "admin", role: "OWNER" as const };

    await service.updateConfig(
      { weights: { stone: 5, scrap_metal: 3, iron_bar: 0 } },
      actor,
    );

    expect(config.updateMiningConfig).toHaveBeenCalledWith(
      { weights: { stone: 5, scrap_metal: 3 } },
      actor,
      resources,
    );
  });
});

describe("MiningService.mine", () => {
  it("asks the database for active items that belong to mining", async () => {
    const tx = makeTx();
    const { service } = makeService(tx);

    await service.mine("p1", NOW, () => 0.1);

    expect(tx.item.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["stone"] },
        isActive: true,
        obtainedFrom: { has: "MINING" },
      },
    });
  });

  it("mines ten weighted drops, applies the pickaxe multiplier and awards XP", async () => {
    const tx = makeTx();
    const { service, consume, addItemTx } = makeService(tx);

    const result = await service.mine("p1", NOW, () => 0.1);

    expect(result.items).toEqual([{ item: expect.objectContaining({ id: "stone" }), quantity: 20 }]);
    expect(result.quantity).toBe(20);
    expect(result.xpGained).toBe(100);
    expect(result.xp).toBe(0);
    expect(result.level).toBe(2);
    expect(result.leveledUp).toBe(true);
    expect(result.totalMined).toBe(10);
    expect(consume).toHaveBeenCalledTimes(1);
    expect(addItemTx).toHaveBeenCalledTimes(1);
    expect(addItemTx).toHaveBeenCalledWith(expect.anything(), "p1", ITEM, 20, 100);
    const calls = tx.player.update.mock.calls as unknown as [
      { data: { xp: number; level: number; lastActiveAt: Date } },
    ][];
    expect(calls[0]?.[0]?.data).toEqual({ xp: 0, level: 2, lastActiveAt: NOW });
    expect(tx.miningOperation.create).toHaveBeenCalledTimes(1);
    expect(tx.miningOperation.create).toHaveBeenCalledWith({
      data: { playerId: "p1", itemId: "stone", quantity: 20, xp: 100, createdAt: NOW },
    });
  });

  it("levels up when the XP passes the threshold", async () => {
    const tx = makeTx({ ...PLAYER, xp: 95 });
    const { service } = makeService(tx);

    const result = await service.mine("p1", NOW, () => 0.1);

    expect(result.level).toBe(2);
    expect(result.leveledUp).toBe(true);
    expect(result.xp).toBe(95);
    expect(result.xpToNext).toBe(200);
  });

  it("passes a cooldown error through and adds nothing", async () => {
    const tx = makeTx();
    const consume = jest.fn(async () => {
      throw new AppError("COOLDOWN_ACTIVE", "Wait 30 seconds.");
    });
    const { service, addItemTx } = makeService(tx, consume);

    const error = await catchError(() => service.mine("p1", NOW, () => 0.1));

    expect((error as AppError).code).toBe("COOLDOWN_ACTIVE");
    expect(addItemTx).not.toHaveBeenCalled();
    expect(tx.miningOperation.create).not.toHaveBeenCalled();
  });

  it("ignores resources with zero weight", async () => {
    expect(() => pickWeighted([["stone", 0]], () => 0.5)).toThrow(AppError);
  });

  it("refuses a banned player before mining", async () => {
    const tx = makeTx({ ...PLAYER, bannedAt: new Date() });
    const { service, consume } = makeService(tx);

    const error = await catchError(() => service.mine("p1", NOW, () => 0.1));

    expect((error as AppError).code).toBe("ACCOUNT_BANNED");
    expect(consume).not.toHaveBeenCalled();
  });
});
