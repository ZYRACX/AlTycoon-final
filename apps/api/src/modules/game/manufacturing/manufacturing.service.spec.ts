import { describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../../../common/errors/app-error";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { GameConfigService } from "../config/game-config.service";
import type { InventoryService } from "../inventory/inventory.service";
import { ManufacturingService } from "./manufacturing.service";

type Fn = ReturnType<typeof jest.fn>;

const IRON_ORE = {
  id: "iron_ore",
  name: "Iron Ore",
  description: "",
  category: "RESOURCE" as const,
  rarity: "UNCOMMON" as const,
  sellPrice: 25,
  buyPrice: 50,
  emojiName: "iron_ore",
  stackable: true,
  maxStack: 9999,
  isActive: true,
  obtainedFrom: ["MINING"] as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const PURE_IRON = {
  ...IRON_ORE,
  id: "iron_bar",
  name: "Iron Bar",
  category: "MATERIAL" as const,
  sellPrice: 60,
  buyPrice: 120,
  emojiName: "iron_bar",
};

const COAL = { ...IRON_ORE, id: "coal", name: "Coal", emojiName: "coal", sellPrice: 5 };

const RECIPES = [
  {
    id: "pure_iron",
    inputItemId: "iron_ore",
    outputItemId: "iron_bar",
    inputQuantity: 2,
    outputQuantity: 3,
    durationSeconds: 60,
    byproductItemId: "coal",
    byproductChancePercent: 25,
    byproductQuantity: 1,
    isActive: true,
  },
  {
    id: "pure_gold",
    inputItemId: "gold_ore",
    outputItemId: "gold_bar",
    inputQuantity: 1,
    outputQuantity: 1,
    durationSeconds: 120,
    byproductItemId: "coal",
    byproductChancePercent: 10,
    byproductQuantity: 1,
    isActive: false,
  },
];

const JOB = {
  id: "j1",
  playerId: "p1",
  recipeId: "pure_iron",
  batches: 1,
  inputItemId: "iron_ore",
  inputQuantity: 2,
  outputItemId: "iron_bar",
  outputQuantity: 3,
  byproductItemId: "coal",
  byproductChancePercent: 25,
  byproductQuantity: 1,
  startedAt: new Date("2026-12-16T10:00:00.000Z"),
  readyAt: new Date("2026-12-16T10:01:00.000Z"),
  createdAt: new Date("2026-12-16T10:00:00.000Z"),
  updatedAt: new Date("2026-12-16T10:00:00.000Z"),
};

const NOW = new Date("2026-12-16T10:00:00.000Z");
const READY_NOW = new Date("2026-12-16T10:02:00.000Z");

function makeTx(overrides: { player?: unknown; job?: unknown; items?: unknown[] } = {}) {
  const player = overrides.player ?? { id: "p1", bannedAt: null };
  const job = overrides.job === undefined ? null : overrides.job;
  const items = overrides.items ?? [IRON_ORE, PURE_IRON, COAL];
  return {
    $queryRaw: jest.fn(async () => []),
    player: {
      findUnique: jest.fn(async () => player),
      update: jest.fn(async () => ({})),
    },
    item: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        return items.find((item) => (item as { id: string }).id === where.id) ?? null;
      }),
    },
    manufacturingJob: {
      findUnique: jest.fn(async () => job),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "j1",
        ...data,
        createdAt: NOW,
        updatedAt: NOW,
      })),
      delete: jest.fn(async () => ({})),
    },
  };
}

function makeService(
  tx: ReturnType<typeof makeTx>,
  removeItemTx: Fn = jest.fn(async () => 0),
  addItemTx: Fn = jest.fn(async () => 1),
) {
  const prisma = {
    $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
    manufacturingJob: { findUnique: jest.fn(async () => null) },
    item: { findMany: jest.fn(async () => []) },
  };
  const config = {
    load: jest.fn(async () => ({
      settings: { inventoryCapacity: 100 },
      manufacturing: RECIPES,
    })),
    getManufacturingRecipes: jest.fn(async () => RECIPES),
    updateManufacturingRecipes: jest.fn(async (recipes: typeof RECIPES) => recipes),
  };
  const inventory = { removeItemTx, addItemTx };
  const service = new ManufacturingService(
    prisma as unknown as PrismaService,
    config as unknown as GameConfigService,
    inventory as unknown as InventoryService,
  );
  return { service, prisma, config, removeItemTx, addItemTx };
}

async function catchError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("ManufacturingService.start", () => {
  it("consumes input for all batches and stores a job snapshot for the recipe", async () => {
    const tx = makeTx();
    const { service, removeItemTx } = makeService(tx);

    const result = await service.start("p1", "pure_iron", 2, NOW);

    expect(removeItemTx).toHaveBeenCalledWith(expect.anything(), "p1", "iron_ore", 4);
    expect(tx.manufacturingJob.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        playerId: "p1",
        recipeId: "pure_iron",
        batches: 2,
        inputItemId: "iron_ore",
        inputQuantity: 4,
        outputItemId: "iron_bar",
        outputQuantity: 6,
        byproductItemId: "coal",
        byproductChancePercent: 25,
        byproductQuantity: 1,
        startedAt: NOW,
        readyAt: new Date("2026-12-16T10:02:00.000Z"),
      }),
    });
    expect(result.job).toEqual(
      expect.objectContaining({
        recipeId: "pure_iron",
        batches: 2,
        ready: false,
        remainingSeconds: 120,
        inputItemName: "Iron Ore",
        outputItemName: "Iron Bar",
        byproductItemName: "Coal",
      }),
    );
  });

  it("refuses an unknown or disabled recipe", async () => {
    const tx = makeTx();
    const { service, removeItemTx } = makeService(tx);

    const unknown = await catchError(() => service.start("p1", "pure_silver", 1, NOW));
    const disabled = await catchError(() => service.start("p1", "pure_gold", 1, NOW));

    expect((unknown as AppError).code).toBe("NOT_FOUND");
    expect((disabled as AppError).code).toBe("NOT_FOUND");
    expect(removeItemTx).not.toHaveBeenCalled();
  });

  it("refuses a player who already has a job", async () => {
    const tx = makeTx({ job: JOB });
    const { service, removeItemTx } = makeService(tx);

    const error = await catchError(() => service.start("p1", "pure_iron", 1, NOW));

    expect((error as AppError).code).toBe("ACTION_NOT_ALLOWED");
    expect(removeItemTx).not.toHaveBeenCalled();
  });

  it("refuses a banned player", async () => {
    const tx = makeTx({ player: { id: "p1", bannedAt: NOW } });
    const { service, removeItemTx } = makeService(tx);

    const error = await catchError(() => service.start("p1", "pure_iron", 1, NOW));

    expect((error as AppError).code).toBe("ACCOUNT_BANNED");
    expect(removeItemTx).not.toHaveBeenCalled();
  });
});

describe("ManufacturingService.collect", () => {
  it("refuses a job that is not ready yet", async () => {
    const tx = makeTx({ job: JOB });
    const { service, addItemTx } = makeService(tx);

    const error = await catchError(() => service.collect("p1", NOW, () => 0));

    expect((error as AppError).code).toBe("ACTION_NOT_ALLOWED");
    expect((error as AppError).details?.remainingSeconds).toBe(60);
    expect(addItemTx).not.toHaveBeenCalled();
  });

  it("gives the output item and rolls the byproduct once per batch", async () => {
    const tx = makeTx({ job: { ...JOB, batches: 3, byproductQuantity: 2 } });
    const { service, addItemTx } = makeService(tx);
    const rolls = [0.1, 0.5, 0.2];
    let index = 0;

    const result = await service.collect("p1", READY_NOW, () => rolls[index++] ?? 1);

    expect(addItemTx).toHaveBeenCalledTimes(2);
    expect(addItemTx).toHaveBeenCalledWith(expect.anything(), "p1", PURE_IRON, 3, 100);
    expect(addItemTx).toHaveBeenCalledWith(expect.anything(), "p1", COAL, 4, 100);
    expect(result.output).toEqual({
      item: expect.objectContaining({ id: "iron_bar" }),
      quantity: 3,
    });
    expect(result.byproduct).toEqual({
      item: expect.objectContaining({ id: "coal" }),
      quantity: 4,
    });
    expect(tx.manufacturingJob.delete).toHaveBeenCalledWith({ where: { id: "j1" } });
  });

  it("gives no byproduct when every batch roll is over the chance", async () => {
    const tx = makeTx({ job: { ...JOB, batches: 2 } });
    const { service, addItemTx } = makeService(tx);

    const result = await service.collect("p1", READY_NOW, () => 0.5);

    expect(addItemTx).toHaveBeenCalledTimes(1);
    expect(result.byproduct).toBeNull();
  });

  it("answers NOT_FOUND when the player has no job", async () => {
    const tx = makeTx();
    const { service } = makeService(tx);

    const error = await catchError(() => service.collect("p1", READY_NOW, () => 0));

    expect((error as AppError).code).toBe("NOT_FOUND");
  });
});

describe("ManufacturingService.updateConfigured", () => {
  it("rejects recipe references to item ids that do not exist", async () => {
    const tx = makeTx();
    const { service, prisma, config } = makeService(tx);
    (prisma.item.findMany as Fn).mockResolvedValue([IRON_ORE, PURE_IRON]);

    const error = await catchError(() =>
      service.updateConfigured(
        {
          recipes: [{ ...RECIPES[0]!, byproductItemId: "missing_coal" }],
        },
        { id: "admin-1", username: "owner", role: "OWNER" },
      ),
    );

    expect((error as AppError).code).toBe("VALIDATION_FAILED");
    expect((error as AppError).message).toContain('unknown byproduct item "missing_coal"');
    expect(config.updateManufacturingRecipes).not.toHaveBeenCalled();
  });

  it("rejects active recipes that reference disabled input or output items", async () => {
    const tx = makeTx();
    const { service, prisma } = makeService(tx);
    (prisma.item.findMany as Fn).mockResolvedValue([
      { id: "iron_ore", isActive: true },
      { id: "iron_bar", isActive: false },
      { id: "coal", isActive: true },
    ]);

    const error = await catchError(() =>
      service.updateConfigured(
        {
          recipes: [{ ...RECIPES[0]!, byproductItemId: "coal" }],
        },
        { id: "admin-1", username: "owner", role: "OWNER" },
      ),
    );

    expect((error as AppError).code).toBe("VALIDATION_FAILED");
    expect((error as AppError).message).toContain('disabled output item "iron_bar"');
  });
});
