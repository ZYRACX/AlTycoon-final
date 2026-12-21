import { describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../../../common/errors/app-error";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { AuditService } from "../audit.service";
import { MineService } from "./mine.service";

type Fn = ReturnType<typeof jest.fn>;

const STONE = {
  id: "stone",
  name: "Stone",
  description: "",
  category: "RESOURCE",
  rarity: "COMMON",
  sellPrice: 2,
  buyPrice: 5,
  emojiName: "stone",
  stackable: true,
  maxStack: 9999,
  isActive: true,
  obtainedFrom: ["MINING"],
  createdAt: new Date(),
  updatedAt: new Date(),
};

const IRON = { ...STONE, id: "iron_ore", name: "Iron Ore", emojiName: "iron_ore", obtainedFrom: [] };

function mineRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "starter_mine",
    name: "Starter Mine",
    description: "",
    depth: 1,
    cooldownSeconds: 30,
    xpPerRoll: 10,
    isActive: true,
    sortOrder: 0,
    createdAt: new Date("2026-12-21T00:00:00.000Z"),
    updatedAt: new Date("2026-12-21T00:00:00.000Z"),
    deposits: [
      {
        id: "d1",
        mineId: "starter_mine",
        itemId: "stone",
        weight: 35,
        hardness: 1,
        yieldMin: 1,
        yieldMax: 2,
        item: STONE,
      },
    ],
    ...overrides,
  };
}

type PrismaMock = {
  mine: { findFirst: Fn; findUnique: Fn; findMany: Fn; create: Fn; update: Fn; count: Fn };
};

function makeService(tx: Record<string, unknown> = {}, mine: Partial<PrismaMock["mine"]> = {}) {
  const prismaMine: PrismaMock["mine"] = {
    findFirst: jest.fn(async () => mineRow()),
    findUnique: jest.fn(async () => mineRow()),
    findMany: jest.fn(async () => [mineRow()]),
    create: jest.fn(async () => mineRow()),
    update: jest.fn(async () => mineRow()),
    count: jest.fn(async () => 0),
    ...mine,
  };
  const prisma = {
    mine: prismaMine,
    $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const audit = { record: jest.fn(async () => undefined) };
  const service = new MineService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );
  return { service, audit, prisma: prismaMine };
}

async function catchError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("MineService.resolveActiveMine", () => {
  it("returns the default active mine when no id is given", async () => {
    const { service, prisma } = makeService();

    const mine = await service.resolveActiveMine();

    expect(mine.id).toBe("starter_mine");
    expect(prisma.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } }),
    );
  });

  it("refuses when no active mine exists", async () => {
    const { service } = makeService({}, { findFirst: jest.fn(async () => null) });

    const error = await catchError(() => service.resolveActiveMine());

    expect((error as AppError).code).toBe("NOT_FOUND");
  });
});

describe("MineService.updateMine", () => {
  it("refuses to disable the last active mine", async () => {
    const tx = {
      mine: {
        count: jest.fn(async () => 0),
        update: jest.fn(async () => ({})),
      },
    };
    const { service, audit } = makeService(tx);

    const error = await catchError(() =>
      service.updateMine(
        "starter_mine",
        { isActive: false },
        { id: "a1", username: "admin", role: "OWNER" },
      ),
    );

    expect((error as AppError).code).toBe("ACTION_NOT_ALLOWED");
    expect(tx.mine.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("replaces deposits and keeps obtainedFrom in sync", async () => {
    const before = mineRow();
    const updated = mineRow({
      cooldownSeconds: 45,
      deposits: [
        {
          id: "d2",
          mineId: "starter_mine",
          itemId: "iron_ore",
          weight: 10,
          hardness: 1.2,
          yieldMin: 1,
          yieldMax: 1,
          item: IRON,
        },
      ],
    });
    const tx = {
      mine: {
        count: jest.fn(async () => 1),
        update: jest.fn(async () => updated),
        findUniqueOrThrow: jest.fn(async () => updated),
      },
      mineDeposit: {
        deleteMany: jest.fn(async () => ({})),
        create: jest.fn(async () => ({})),
        findMany: jest.fn(async () => [{ itemId: "iron_ore" }]),
      },
      item: {
        findMany: jest.fn(async (args: { where?: unknown }) =>
          args?.where ? [{ id: "iron_ore" }] : [STONE, IRON],
        ),
        update: jest.fn(async () => ({})),
      },
      auditLog: { create: jest.fn(async () => ({})) },
    };
    const { service, audit } = makeService(tx, { findUnique: jest.fn(async () => before) });

    const result = await service.updateMine(
      "starter_mine",
      {
        cooldownSeconds: 45,
        deposits: [{ itemId: "iron_ore", weight: 10, hardness: 1.2, yieldMin: 1, yieldMax: 1 }],
        reason: "new ore",
      },
      { id: "a1", username: "admin", role: "OWNER" },
    );

    expect(result.cooldownSeconds).toBe(45);
    expect(tx.mineDeposit.deleteMany).toHaveBeenCalledWith({ where: { mineId: "starter_mine" } });
    expect(tx.mineDeposit.create).toHaveBeenCalledWith({
      data: {
        mineId: "starter_mine",
        itemId: "iron_ore",
        weight: 10,
        hardness: 1.2,
        yieldMin: 1,
        yieldMax: 1,
      },
    });
    // stone loses MINING, iron_ore gains it.
    expect(tx.item.update).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledTimes(1);
    const call = (audit.record.mock.calls as unknown as [unknown, unknown, { action: string }][])[0]?.[2];
    expect(call?.action).toBe("MINE_UPDATE");
  });
});

describe("MineService.updateMine validation", () => {
  it("refuses a deposit item that is not in the catalog", async () => {
    const before = mineRow();
    const tx = {
      mine: { count: jest.fn(async () => 1) },
      item: { findMany: jest.fn(async () => []) },
    };
    const { service } = makeService(tx, { findUnique: jest.fn(async () => before) });

    const error = await catchError(() =>
      service.updateMine(
        "starter_mine",
        { deposits: [{ itemId: "unknown_ore", weight: 5, hardness: 1, yieldMin: 1, yieldMax: 1 }] },
        { id: "a1", username: "admin", role: "OWNER" },
      ),
    );

    expect((error as AppError).code).toBe("VALIDATION_FAILED");
  });
});
