import { describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../../../common/errors/app-error";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { CooldownsService } from "../cooldowns/cooldowns.service";
import type { GameConfigService } from "../config/game-config.service";
import type { InventoryService } from "../inventory/inventory.service";
import { LevelingService } from "../leveling/leveling.service";
import { ExplorationService } from "./exploration.service";

type Fn = ReturnType<typeof jest.fn>;

const PLAYER = {
  id: "p1",
  discordId: "123",
  username: "miner",
  displayName: "Miner",
  money: 100,
  xp: 0,
  level: 1,
  currentEquipmentId: "wooden_pickaxe",
  bannedAt: null,
  banReason: null,
  lastActiveAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const SCRAP_METAL = {
  id: "scrap_metal",
  name: "Scrap Metal",
  description: "",
  category: "MATERIAL" as const,
  rarity: "COMMON" as const,
  sellPrice: 8,
  buyPrice: 0,
  emojiName: "scrap_metal",
  stackable: true,
  maxStack: 9999,
  isActive: true,
  obtainedFrom: ["EXPLORATION"] as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const BROKEN_BULB = {
  ...SCRAP_METAL,
  id: "broken_bulb",
  name: "Broken Bulb",
  sellPrice: 3,
  emojiName: "broken_bulb",
};

const NOW = new Date("2026-12-18T10:00:00.000Z");

function makeTx(overrides: { player?: unknown; items?: unknown[] } = {}) {
  const player = overrides.player ?? PLAYER;
  const items = overrides.items ?? [SCRAP_METAL, BROKEN_BULB];
  return {
    $queryRaw: jest.fn(async () => []),
    player: {
      findUnique: jest.fn(async () => player),
      update: jest.fn(async () => ({})),
    },
    item: { findMany: jest.fn(async () => items) },
    playerStats: { upsert: jest.fn(async () => ({})) },
    playerActivityLog: { create: jest.fn(async () => ({})) },
  };
}

function makeService(
  tx: ReturnType<typeof makeTx>,
  consume: Fn = jest.fn(async () => new Date("2026-12-18T10:01:00.000Z")),
  addItemTx: Fn = jest.fn(async () => 1),
) {
  const prisma = {
    $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
    item: { findMany: jest.fn(async () => []) },
  };
  const config = {
    load: jest.fn(async () => ({
      settings: { inventoryCapacity: 100, xpPerLevelBase: 100 },
      explorationWeights: { scrap_metal: 50, broken_bulb: 50 },
    })),
  };
  const cooldowns = { consume };
  const inventory = { addItemTx };
  const service = new ExplorationService(
    prisma as unknown as PrismaService,
    config as unknown as GameConfigService,
    cooldowns as unknown as CooldownsService,
    inventory as unknown as InventoryService,
    new LevelingService(),
  );
  return { service, consume, addItemTx, tx };
}

async function catchError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("ExplorationService.explore", () => {
  it("asks the database for active items that belong to exploration", async () => {
    const tx = makeTx();
    const { service } = makeService(tx);

    await service.explore("p1", NOW, () => 0.1);

    expect(tx.item.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["scrap_metal", "broken_bulb"] },
        isActive: true,
        obtainedFrom: { has: "EXPLORATION" },
      },
    });
  });

  it("makes ten weighted scrap rolls, awards XP and starts the exploration cooldown", async () => {
    const tx = makeTx();
    const { service, consume, addItemTx } = makeService(tx);

    const result = await service.explore("p1", NOW, () => 0.1);

    expect(consume).toHaveBeenCalledWith(expect.anything(), "p1", "EXPLORATION", NOW, 60);
    expect(addItemTx).toHaveBeenCalledTimes(1);
    expect(addItemTx).toHaveBeenCalledWith(expect.anything(), "p1", SCRAP_METAL, 10, 100);
    expect(result).toEqual(
      expect.objectContaining({
        items: [{ item: expect.objectContaining({ id: "scrap_metal", sellPrice: 8 }), quantity: 10 }],
        quantity: 10,
        xpGained: 100,
        xp: 0,
        level: 2,
        leveledUp: true,
        cooldownExpiresAt: "2026-12-18T10:01:00.000Z",
      }),
    );
    expect(tx.playerStats.upsert).toHaveBeenCalledWith({
      where: { playerId: "p1" },
      create: { playerId: "p1", totalItemsCollected: 10 },
      update: { totalItemsCollected: { increment: 10 } },
    });
  });

  it("picks another scrap item when the roll is high", async () => {
    const tx = makeTx();
    const { service, addItemTx } = makeService(tx);

    const result = await service.explore("p1", NOW, () => 0.9);

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.item.id).toBe("broken_bulb");
    expect(addItemTx).toHaveBeenCalledWith(expect.anything(), "p1", BROKEN_BULB, 10, 100);
  });

  it("mixes items across the ten rolls", async () => {
    const tx = makeTx();
    const { service, addItemTx } = makeService(tx);
    let call = 0;
    const rng = () => (call++ % 2 === 0 ? 0.1 : 0.9);

    const result = await service.explore("p1", NOW, rng);

    expect(result.quantity).toBe(10);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]?.item.id).toBe("scrap_metal");
    expect(result.items[0]?.quantity).toBe(5);
    expect(result.items[1]?.item.id).toBe("broken_bulb");
    expect(result.items[1]?.quantity).toBe(5);
    expect(addItemTx).toHaveBeenCalledTimes(2);
    expect(addItemTx).toHaveBeenCalledWith(expect.anything(), "p1", SCRAP_METAL, 5, 100);
    expect(addItemTx).toHaveBeenCalledWith(expect.anything(), "p1", BROKEN_BULB, 5, 100);
    expect(tx.playerActivityLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        playerId: "p1",
        action: "EXPLORATION",
        xp: 100,
        items: [
          { itemId: "scrap_metal", itemName: "Scrap Metal", emojiName: "scrap_metal", quantity: 5 },
          { itemId: "broken_bulb", itemName: "Broken Bulb", emojiName: "broken_bulb", quantity: 5 },
        ],
      }),
    });
  });

  it("returns the total exploration XP in the admin config", async () => {
    const { service } = makeService(makeTx());

    const config = await service.getConfig();

    expect(config.explorationXp).toBe(100);
  });

  it("can find a Resource catalog item when it is configured for exploration", async () => {
    const copperOre = { ...SCRAP_METAL, id: "copper_ore", name: "Copper Ore", category: "RESOURCE" as const, obtainedFrom: ["EXPLORATION"] as const };
    const tx = makeTx({ items: [copperOre] });
    const { service, addItemTx } = makeService(tx);
    const config = service["config"] as unknown as { load: Fn };
    config.load.mockResolvedValue({
      settings: { inventoryCapacity: 100, xpPerLevelBase: 100 },
      explorationWeights: { copper_ore: 100 },
    });

    const result = await service.explore("p1", NOW, () => 0.1);

    expect(result.items[0]?.item.id).toBe("copper_ore");
    expect(addItemTx).toHaveBeenCalledWith(expect.anything(), "p1", copperOre, 10, 100);
  });

  it("refuses a banned player before the cooldown", async () => {
    const tx = makeTx({ player: { ...PLAYER, bannedAt: NOW } });
    const { service, consume, addItemTx } = makeService(tx);

    const error = await catchError(() => service.explore("p1", NOW, () => 0.1));

    expect((error as AppError).code).toBe("ACCOUNT_BANNED");
    expect(consume).not.toHaveBeenCalled();
    expect(addItemTx).not.toHaveBeenCalled();
  });

  it("passes a cooldown error through and adds nothing", async () => {
    const tx = makeTx();
    const consume = jest.fn(async () => {
      throw new AppError("COOLDOWN_ACTIVE", "Wait 30 seconds.");
    });
    const { service, addItemTx } = makeService(tx, consume);

    const error = await catchError(() => service.explore("p1", NOW, () => 0.1));

    expect((error as AppError).code).toBe("COOLDOWN_ACTIVE");
    expect(addItemTx).not.toHaveBeenCalled();
  });

  it("refuses when no active scrap item exists", async () => {
    const tx = makeTx({ items: [] });
    const { service, consume, addItemTx } = makeService(tx);

    const error = await catchError(() => service.explore("p1", NOW, () => 0.1));

    expect((error as AppError).code).toBe("ACTION_NOT_ALLOWED");
    expect(consume).not.toHaveBeenCalled();
    expect(addItemTx).not.toHaveBeenCalled();
  });

  it("passes an inventory full error through without changing the player", async () => {
    const tx = makeTx();
    const addItemTx: Fn = jest.fn(async () => {
      throw new AppError("INVENTORY_FULL");
    });
    const { service } = makeService(tx, undefined, addItemTx);

    const error = await catchError(() => service.explore("p1", NOW, () => 0.1));

    expect((error as AppError).code).toBe("INVENTORY_FULL");
    expect(tx.player.update).not.toHaveBeenCalled();
    expect(tx.playerStats.upsert).not.toHaveBeenCalled();
  });
});
