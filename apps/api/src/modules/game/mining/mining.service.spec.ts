import { describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../../../common/errors/app-error";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { CooldownsService } from "../cooldowns/cooldowns.service";
import type { GameConfigService } from "../config/game-config.service";
import type { InventoryService } from "../inventory/inventory.service";
import { LevelingService } from "../leveling/leveling.service";
import type { MineService } from "../mines/mine.service";
import {
  canBreakOre,
  MiningService,
  pickWeighted,
  rollDepositYield,
} from "./mining.service";

type Fn = ReturnType<typeof jest.fn>;

const STONE_ITEM = {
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

const DIAMOND_ITEM = {
  ...STONE_ITEM,
  id: "diamond",
  name: "Diamond",
  rarity: "VERY_RARE" as const,
  sellPrice: 300,
  buyPrice: 600,
  emojiName: "diamond",
};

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
    miningMultiplier: 1.2,
    requiredLevel: 1,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  stats: null,
};

const STONE_DEPOSIT = {
  itemId: "stone",
  weight: 100,
  hardness: 1,
  yieldMin: 1,
  yieldMax: 1,
  item: STONE_ITEM,
};

const DIAMOND_DEPOSIT = {
  itemId: "diamond",
  weight: 100,
  hardness: 3,
  yieldMin: 1,
  yieldMax: 1,
  item: DIAMOND_ITEM,
};

function makeMine(deposits: unknown[] = [STONE_DEPOSIT]) {
  return {
    id: "starter_mine",
    name: "Starter Mine",
    description: "",
    depth: 1,
    cooldownSeconds: 30,
    xpPerRoll: 10,
    isActive: true,
    sortOrder: 0,
    deposits,
  };
}

function makeTx(player: unknown = PLAYER) {
  return {
    $queryRaw: jest.fn(async () => []),
    player: {
      findUnique: jest.fn(async () => player),
      update: jest.fn(async () => ({})),
    },
    playerStats: { upsert: jest.fn(async () => ({ totalMined: 10 })) },
    miningOperation: { create: jest.fn(async () => ({})) },
    playerActivityLog: { create: jest.fn(async () => ({})) },
  };
}

function makeService(
  tx: ReturnType<typeof makeTx>,
  options: {
    mine?: ReturnType<typeof makeMine>;
    consume?: Fn;
    addItemTx?: Fn;
  } = {},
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
    })),
  };
  const consume = options.consume ?? jest.fn(async () => new Date("2026-12-15T10:00:30.000Z"));
  const addItemTx = options.addItemTx ?? jest.fn(async () => 2);
  const cooldowns = { consume };
  const inventory = { addItemTx };
  const mines = {
    resolveActiveMine: jest.fn(async () => options.mine ?? makeMine()),
    resolveConfigMine: jest.fn(async () => ({ ...makeMine(), deposits: [] })),
    updateMine: jest.fn(async () => ({})),
  };
  const service = new MiningService(
    prisma as unknown as PrismaService,
    config as unknown as GameConfigService,
    cooldowns as unknown as CooldownsService,
    inventory as unknown as InventoryService,
    new LevelingService(),
    mines as unknown as MineService,
  );
  return { service, consume, addItemTx, mines, config };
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

  it("rolls a yield inside the deposit range", () => {
    expect(rollDepositYield(1, 1, () => 0.99)).toBe(1);
    expect(rollDepositYield(1, 2, () => 0)).toBe(1);
    expect(rollDepositYield(1, 2, () => 0.99)).toBe(2);
  });

  it("breaks an ore only when the pickaxe power reaches its hardness", () => {
    expect(canBreakOre(1, 1)).toBe(true);
    expect(canBreakOre(1.2, 1.2)).toBe(true);
    expect(canBreakOre(1, 1.2)).toBe(false);
  });
});

describe("MiningService.mine", () => {
  it("uses the active mine cooldown, XP and ore list", async () => {
    const tx = makeTx();
    const { service, consume, addItemTx } = makeService(tx);

    const result = await service.mine("p1", NOW, () => 0.1);

    expect(result.mineId).toBe("starter_mine");
    expect(result.mineName).toBe("Starter Mine");
    expect(result.items).toEqual([{ item: expect.objectContaining({ id: "stone" }), quantity: 10 }]);
    expect(result.quantity).toBe(10);
    expect(result.failedSwings).toBe(0);
    expect(result.xpGained).toBe(100);
    expect(result.totalMined).toBe(10);
    expect(consume).toHaveBeenCalledWith(expect.anything(), "p1", "MINING", NOW, 30);
    expect(addItemTx).toHaveBeenCalledTimes(1);
    expect(addItemTx).toHaveBeenCalledWith(expect.anything(), "p1", STONE_ITEM, 10, 100);
    expect(tx.miningOperation.create).toHaveBeenCalledWith({
      data: {
        playerId: "p1",
        mineId: "starter_mine",
        itemId: "stone",
        quantity: 10,
        xp: 100,
        createdAt: NOW,
      },
    });
  });

  it("fails swings on ore harder than the equipped pickaxe", async () => {
    const tx = makeTx();
    const { service, addItemTx } = makeService(tx, {
      mine: makeMine([DIAMOND_DEPOSIT]),
    });

    const result = await service.mine("p1", NOW, () => 0.1);

    expect(result.items).toEqual([]);
    expect(result.quantity).toBe(0);
    expect(result.failedSwings).toBe(10);
    expect(addItemTx).not.toHaveBeenCalled();
    expect(result.xpGained).toBe(100);
    expect(tx.miningOperation.create).not.toHaveBeenCalled();
  });

  it("breaks harder ore with a stronger pickaxe and uses the deposit yield", async () => {
    const tx = makeTx({
      ...PLAYER,
      xp: 95,
      currentEquipment: { ...PLAYER.currentEquipment, miningMultiplier: 3 },
    });
    const diamond = { ...DIAMOND_DEPOSIT, yieldMin: 1, yieldMax: 2 };
    const { service, addItemTx } = makeService(tx, { mine: makeMine([diamond]) });

    const result = await service.mine("p1", NOW, () => 0.99);

    expect(result.failedSwings).toBe(0);
    expect(result.quantity).toBe(20);
    expect(result.items).toEqual([
      { item: expect.objectContaining({ id: "diamond" }), quantity: 20 },
    ]);
    expect(result.leveledUp).toBe(true);
    expect(result.level).toBe(2);
    expect(addItemTx).toHaveBeenCalledWith(expect.anything(), "p1", DIAMOND_ITEM, 20, 100);
  });

  it("passes a cooldown error through and adds nothing", async () => {
    const tx = makeTx();
    const consume = jest.fn(async () => {
      throw new AppError("COOLDOWN_ACTIVE", "Wait 30 seconds.");
    });
    const { service, addItemTx } = makeService(tx, { consume });

    const error = await catchError(() => service.mine("p1", NOW, () => 0.1));

    expect((error as AppError).code).toBe("COOLDOWN_ACTIVE");
    expect(addItemTx).not.toHaveBeenCalled();
    expect(tx.miningOperation.create).not.toHaveBeenCalled();
  });

  it("refuses a banned player before mining", async () => {
    const tx = makeTx({ ...PLAYER, bannedAt: new Date() });
    const { service, consume } = makeService(tx);

    const error = await catchError(() => service.mine("p1", NOW, () => 0.1));

    expect((error as AppError).code).toBe("ACCOUNT_BANNED");
    expect(consume).not.toHaveBeenCalled();
  });

  it("refuses a mine with no active source item", async () => {
    const tx = makeTx();
    const inactive = { ...STONE_DEPOSIT, item: { ...STONE_ITEM, isActive: false } };
    const { service, consume } = makeService(tx, { mine: makeMine([inactive]) });

    const error = await catchError(() => service.mine("p1", NOW, () => 0.1));

    expect((error as AppError).code).toBe("ACTION_NOT_ALLOWED");
    expect(consume).not.toHaveBeenCalled();
  });
});

describe("MiningService.updateConfig", () => {
  it("stores cooldown, XP and weights on the mine and keeps deposit hardness", async () => {
    const resources = [
      { id: "stone", name: "Stone", rarity: "COMMON" as const, emojiName: "stone", isActive: true, obtainedFrom: ["MINING"] },
      { id: "scrap_metal", name: "Scrap Metal", rarity: "COMMON" as const, emojiName: "scrap_metal", isActive: true, obtainedFrom: ["MINING"] },
      { id: "iron_bar", name: "Iron Bar", rarity: "UNCOMMON" as const, emojiName: "iron_bar", isActive: true, obtainedFrom: ["MINING"] },
    ];
    const prisma = {
      $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn({})),
      item: { findMany: jest.fn(async () => resources) },
    };
    const mine = {
      ...makeMine(),
      deposits: [
        {
          itemId: "stone",
          weight: 35,
          hardness: 2.5,
          yieldMin: 2,
          yieldMax: 3,
          item: STONE_ITEM,
        },
      ],
    };
    const mines = {
      resolveConfigMine: jest.fn(async () => mine),
      updateMine: jest.fn(async () => mine),
      defaultMine: jest.fn(),
    };
    const service = new MiningService(
      prisma as unknown as PrismaService,
      {} as GameConfigService,
      {} as CooldownsService,
      {} as InventoryService,
      new LevelingService(),
      mines as unknown as MineService,
    );
    const actor = { id: "a1", username: "admin", role: "OWNER" as const };

    await service.updateConfig(
      { cooldownSeconds: 45, miningXp: 20, weights: { stone: 5, scrap_metal: 3, iron_bar: 0 }, reason: "tune" },
      actor,
    );
    expect(mines.updateMine).toHaveBeenCalledWith(
      "starter_mine",
      {
        cooldownSeconds: 45,
        xpPerRoll: 20,
        deposits: [
          { itemId: "stone", weight: 5, hardness: 2.5, yieldMin: 2, yieldMax: 3 },
          { itemId: "scrap_metal", weight: 3, hardness: 1, yieldMin: 1, yieldMax: 1 },
        ],
        reason: "tune",
      },
      actor,
    );
  });

  it("accepts a full deposit list with hardness and yield range", async () => {
    const resources = [
      { id: "diamond", name: "Diamond", rarity: "VERY_RARE" as const, emojiName: "diamond", isActive: true, obtainedFrom: ["MINING"] },
    ];
    const prisma = {
      $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn({})),
      item: { findMany: jest.fn(async () => resources) },
    };
    const mine = { ...makeMine(), deposits: [] };
    const mines = {
      resolveConfigMine: jest.fn(async () => mine),
      updateMine: jest.fn(async () => mine),
      defaultMine: jest.fn(),
    };
    const service = new MiningService(
      prisma as unknown as PrismaService,
      {} as GameConfigService,
      {} as CooldownsService,
      {} as InventoryService,
      new LevelingService(),
      mines as unknown as MineService,
    );
    const actor = { id: "a1", username: "admin", role: "OWNER" as const };

    await service.updateConfig(
      {
        deposits: [
          { itemId: "diamond", weight: 4, hardness: 3, yieldMin: 1, yieldMax: 2 },
          { itemId: "not_in_catalog", weight: 1, hardness: 1, yieldMin: 1, yieldMax: 1 },
        ],
      },
      actor,
    );
    expect(mines.updateMine).toHaveBeenCalledWith(
      "starter_mine",
      {
        cooldownSeconds: undefined,
        xpPerRoll: undefined,
        deposits: [{ itemId: "diamond", weight: 4, hardness: 3, yieldMin: 1, yieldMax: 2 }],
      },
      actor,
    );
  });
});
