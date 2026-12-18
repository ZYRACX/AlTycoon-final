import { describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../../../common/errors/app-error";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { AuditService } from "../audit.service";
import type { GameConfigService } from "../config/game-config.service";
import { InventoryService } from "./inventory.service";

type Fn = ReturnType<typeof jest.fn>;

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

function makeTx(parts: { invRow?: unknown; total?: number } = {}) {
  return {
    player: { findUnique: jest.fn(async () => ({ id: "p1" })) },
    item: { findUnique: jest.fn(async () => ITEM) },
    inventory: {
      findUnique: jest.fn(async () => parts.invRow ?? null),
      aggregate: jest.fn(async () => ({ _sum: { quantity: parts.total ?? 0 } })),
      upsert: jest.fn(async () => ({})),
      update: jest.fn(async () => ({})),
      delete: jest.fn(async () => ({})),
    },
    auditLog: { create: jest.fn(async () => ({})) },
    $queryRaw: jest.fn(async () => []),
  };
}

async function catchError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

function makeService(tx: ReturnType<typeof makeTx>, capacity = 100) {
  const prisma = {
    player: { findUnique: jest.fn(async () => null) },
    $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const config = {
    getSettings: jest.fn(async () => ({ inventoryCapacity: capacity })),
  };
  const audit = { record: jest.fn(async () => undefined) };
  return new InventoryService(
    prisma as unknown as PrismaService,
    config as unknown as GameConfigService,
    audit as unknown as AuditService,
  );
}

describe("InventoryService.addItemTx", () => {
  it("adds a stack inside the capacity", async () => {
    const tx = makeTx({ total: 10 });
    const service = makeService(tx);

    const next = await service.addItemTx(
      tx as never,
      "p1",
      ITEM as never,
      5,
      100,
    );

    expect(next).toBe(5);
    expect(tx.inventory.upsert).toHaveBeenCalledTimes(1);
  });

  it("rejects a grant that would pass the inventory capacity", async () => {
    const tx = makeTx({ total: 98 });
    const service = makeService(tx);

    const error = await catchError(() =>
      service.addItemTx(tx as never, "p1", ITEM as never, 5, 100),
    );

    expect((error as AppError).code).toBe("INVENTORY_FULL");
    expect(tx.inventory.upsert).not.toHaveBeenCalled();
  });

  it("rejects a grant above the item max stack", async () => {
    const tx = makeTx({ invRow: { quantity: 9998 } });
    const service = makeService(tx);

    const error = await catchError(() =>
      service.addItemTx(tx as never, "p1", ITEM as never, 5, 100_000),
    );

    expect((error as AppError).code).toBe("INVENTORY_FULL");
  });
});

describe("InventoryService.removeItemTx", () => {
  it("rejects removing more than the player has", async () => {
    const tx = makeTx({ invRow: { id: "i1", quantity: 2 } });
    const service = makeService(tx);
    (tx.inventory.findUnique as Fn).mockResolvedValueOnce({ id: "i1", quantity: 2 });

    const error = await catchError(() =>
      service.removeItemTx(tx as never, "p1", "stone", 3),
    );

    expect((error as AppError).code).toBe("INSUFFICIENT_ITEMS");
    expect(tx.inventory.update).not.toHaveBeenCalled();
  });

  it("deletes the row when the quantity reaches zero", async () => {
    const tx = makeTx();
    (tx.inventory.findUnique as Fn).mockResolvedValueOnce({ id: "i1", quantity: 2 });
    const service = makeService(tx);

    const next = await service.removeItemTx(tx as never, "p1", "stone", 2);

    expect(next).toBe(0);
    expect(tx.inventory.delete).toHaveBeenCalledTimes(1);
  });
});

describe("InventoryService.adminChange", () => {
  it("writes an ITEM_GRANT audit row in the same transaction", async () => {
    const tx = makeTx();
    const service = makeService(tx);
    const audit = (service as unknown as { audit: { record: Fn } }).audit;

    const result = await service.adminChange(
      "11111111-1111-4111-8111-111111111111",
      { itemId: "stone", quantity: 4, reason: "event reward" },
      { id: "admin-1", username: "owner", role: "OWNER" },
    );

    expect(result.quantity).toBe(4);
    expect(audit.record).toHaveBeenCalledTimes(1);
    const call = (audit.record.mock.calls as unknown as [unknown, unknown, { action: string }][])[0]?.[2];
    expect(call?.action).toBe("ITEM_GRANT");
  });
});
