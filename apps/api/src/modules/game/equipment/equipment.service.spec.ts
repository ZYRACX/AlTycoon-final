import { describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../../../common/errors/app-error";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { AuditService } from "../audit.service";
import type { GameConfigService } from "../config/game-config.service";
import type { EconomyService } from "../economy/economy.service";
import { EquipmentService } from "./equipment.service";

const EQUIPMENT = {
  id: "stone_pickaxe",
  name: "Stone Pickaxe",
  description: "",
  price: 250,
  miningMultiplier: 1.2,
  requiredLevel: 1,
  isActive: true,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

function setup(options: { bannedAt?: Date | null; equipment?: typeof EQUIPMENT | null } = {}) {
  const tx = {
    $queryRaw: jest.fn(async () => []),
    player: {
      findUnique: jest.fn(async () => ({ id: "p1", bannedAt: options.bannedAt ?? null })),
      update: jest.fn(async () => ({})),
    },
    playerEquipment: {
      findUnique: jest.fn(async () => options.equipment === null
        ? null
        : { equipment: options.equipment ?? EQUIPMENT }),
    },
  };
  const prisma = {
    $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const service = new EquipmentService(
    prisma as unknown as PrismaService,
    {} as GameConfigService,
    {} as EconomyService,
    {} as AuditService,
  );
  return { service, tx };
}

async function caught(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("EquipmentService.equip", () => {
  it("equips an active owned pickaxe", async () => {
    const { service, tx } = setup();
    const result = await service.equip("p1", "stone_pickaxe");
    expect(result.id).toBe("stone_pickaxe");
    expect(tx.player.update).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: { currentEquipmentId: "stone_pickaxe" },
    });
  });

  it("refuses an inactive owned pickaxe", async () => {
    const { service, tx } = setup({ equipment: { ...EQUIPMENT, isActive: false } });
    const error = await caught(() => service.equip("p1", "stone_pickaxe"));
    expect((error as AppError).code).toBe("ACTION_NOT_ALLOWED");
    expect(tx.player.update).not.toHaveBeenCalled();
  });

  it("refuses a banned player", async () => {
    const { service, tx } = setup({ bannedAt: new Date() });
    const error = await caught(() => service.equip("p1", "stone_pickaxe"));
    expect((error as AppError).code).toBe("ACCOUNT_BANNED");
    expect(tx.playerEquipment.findUnique).not.toHaveBeenCalled();
    expect(tx.player.update).not.toHaveBeenCalled();
  });

  it("refuses equipment the player does not own", async () => {
    const { service, tx } = setup({ equipment: null });
    const error = await caught(() => service.equip("p1", "stone_pickaxe"));
    expect((error as AppError).code).toBe("NOT_FOUND");
    expect(tx.player.update).not.toHaveBeenCalled();
  });
});
