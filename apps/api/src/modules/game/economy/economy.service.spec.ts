import { describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../../../common/errors/app-error";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { AuditService } from "../audit.service";
import type { GameConfigService } from "../config/game-config.service";
import { EconomyService } from "./economy.service";

type Fn = ReturnType<typeof jest.fn>;

function makeTx() {
  return {
    $queryRaw: jest.fn(async () => []),
    player: {
      findUnique: jest.fn(async () => ({ id: "p1", money: 100, bannedAt: null })),
      update: jest.fn(async () => ({})),
    },
    transaction: { create: jest.fn(async () => ({ id: "t1" })) },
    playerStats: { upsert: jest.fn(async () => ({})) },
    inventory: { findUnique: jest.fn(async () => null), update: jest.fn(), delete: jest.fn(), findMany: jest.fn(async () => []), deleteMany: jest.fn() },
    auditLog: { create: jest.fn(async () => ({})) },
  };
}

function makeService(tx: ReturnType<typeof makeTx>) {
  const prisma = {
    $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const config = {
    load: jest.fn(async () => ({
      settings: { sellMultiplier: 1 },
      weights: {},
    })),
  };
  const audit = { record: jest.fn(async () => undefined) };
  return {
    service: new EconomyService(
      prisma as unknown as PrismaService,
      config as unknown as GameConfigService,
      audit as unknown as AuditService,
    ),
    audit,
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

describe("EconomyService.applyMoneyTx", () => {
  it("credits money and writes the transaction and stats", async () => {
    const tx = makeTx();
    const { service } = makeService(tx);

    const result = await service.applyMoneyTx(tx as never, {
      playerId: "p1",
      amount: 250,
      type: "SELL",
      description: "Sold ore",
    });

    expect(result.balanceAfter).toBe(350);
    const calls = tx.player.update.mock.calls as unknown as [{ data: { money: number } }][];
    expect(calls[0]?.[0]?.data.money).toBe(350);
    expect(tx.transaction.create).toHaveBeenCalledTimes(1);
    expect(tx.playerStats.upsert).toHaveBeenCalledTimes(1);
  });

  it("refuses a debit that would make the balance negative", async () => {
    const tx = makeTx();
    const { service } = makeService(tx);

    const error = await catchError(() =>
      service.applyMoneyTx(tx as never, {
        playerId: "p1",
        amount: -101,
        type: "PURCHASE",
        description: "Too expensive",
      }),
    );

    expect((error as AppError).code).toBe("INSUFFICIENT_FUNDS");
    expect(tx.player.update).not.toHaveBeenCalled();
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });
});

describe("EconomyService.adjustBalance", () => {
  it("writes an audit row with the before and after values", async () => {
    const tx = makeTx();
    const { service, audit } = makeService(tx);

    const result = await service.adjustBalance(
      "11111111-1111-4111-8111-111111111111",
      { amount: -50, reason: "refund correction" },
      { id: "admin-1", username: "owner", role: "OWNER" },
    );

    expect(result.balanceAfter).toBe(50);
    expect(audit.record).toHaveBeenCalledTimes(1);
    const entry = (audit.record.mock.calls as unknown as [unknown, unknown, { action: string; metadata: { before: number; after: number } }][])[0]?.[2];
    expect(entry?.action).toBe("BALANCE_ADJUSTMENT");
    expect(entry?.metadata.before).toBe(100);
    expect(entry?.metadata.after).toBe(50);
  });
});

describe("EconomyService.sellAll", () => {
  it("rejects an empty inventory", async () => {
    const tx = makeTx();
    const { service } = makeService(tx);

    const error = await catchError(() => service.sellAll("p1"));

    expect((error as AppError).code).toBe("INSUFFICIENT_ITEMS");
  });

  it("sells every eligible item and credits the total", async () => {
    const tx = makeTx();
    const config = {
      load: jest.fn(async () => ({ settings: { sellMultiplier: 2 }, weights: {} })),
    };
    const prisma = {
      $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
    };
    const service = new EconomyService(
      prisma as unknown as PrismaService,
      config as unknown as GameConfigService,
      { record: jest.fn() } as unknown as AuditService,
    );
    (tx.inventory.findMany as Fn).mockResolvedValueOnce([
      { itemId: "stone", quantity: 3, item: { id: "stone", name: "Stone", sellPrice: 2 } },
      { itemId: "diamond", quantity: 1, item: { id: "diamond", name: "Diamond", sellPrice: 300 } },
    ]);

    const result = await service.sellAll("p1");

    expect(result.totalQuantity).toBe(4);
    expect(result.amount).toBe(2 * 3 * 2 + 300 * 2);
    expect(result.balanceAfter).toBe(100 + result.amount);
    expect(tx.inventory.deleteMany).toHaveBeenCalledTimes(1);
  });
});
