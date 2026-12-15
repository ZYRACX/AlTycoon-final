import { Injectable } from "@nestjs/common";
import type { Equipment } from "@prisma/client";
import type {
  EquipmentCreateInput,
  EquipmentPurchaseResult,
  EquipmentUpdateInput,
  EquipmentView,
  PlayerEquipmentView,
} from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import { AuditService } from "../audit.service";
import { GameConfigService } from "../config/game-config.service";
import { EconomyService } from "../economy/economy.service";
import { type AdminActor, isUniqueViolation } from "../game.types";
import { equipmentView } from "../mappers";

@Injectable()
export class EquipmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: GameConfigService,
    private readonly economy: EconomyService,
    private readonly audit: AuditService,
  ) {}

  async listAll(): Promise<EquipmentView[]> {
    const rows = await this.prisma.equipment.findMany({ orderBy: { price: "asc" } });
    return rows.map(equipmentView);
  }

  async listActive(): Promise<EquipmentView[]> {
    const rows = await this.prisma.equipment.findMany({
      where: { isActive: true },
      orderBy: { price: "asc" },
    });
    return rows.map(equipmentView);
  }

  async get(id: string): Promise<EquipmentView> {
    const row = await this.prisma.equipment.findUnique({ where: { id } });
    if (!row) throw new AppError("NOT_FOUND", "There is no equipment with this id.");
    return equipmentView(row);
  }

  async ownedBy(playerId: string): Promise<PlayerEquipmentView[]> {
    const [rows, player] = await Promise.all([
      this.prisma.playerEquipment.findMany({
        where: { playerId },
        include: { equipment: true },
        orderBy: { acquiredAt: "asc" },
      }),
      this.prisma.player.findUnique({
        where: { id: playerId },
        select: { currentEquipmentId: true },
      }),
    ]);
    return rows.map((row) => ({
      equipment: equipmentView(row.equipment),
      acquiredAt: row.acquiredAt.toISOString(),
      equipped: row.equipmentId === player?.currentEquipmentId,
    }));
  }

  async create(input: EquipmentCreateInput, actor: AdminActor): Promise<EquipmentView> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.equipment.create({ data: input });
        await this.audit.record(tx, actor, {
          action: "EQUIPMENT_CREATE",
          targetType: "equipment",
          targetId: created.id,
          metadata: { after: equipmentView(created) },
        });
        return created;
      });
      return equipmentView(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError("ITEM_EXISTS", "Equipment with that id exists.");
      throw error;
    }
  }

  async update(
    id: string,
    input: EquipmentUpdateInput,
    actor: AdminActor,
  ): Promise<EquipmentView> {
    const before = await this.prisma.equipment.findUnique({ where: { id } });
    if (!before) throw new AppError("NOT_FOUND", "There is no equipment with this id.");

    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.equipment.update({ where: { id }, data: input });
      await this.audit.record(tx, actor, {
        action: "EQUIPMENT_UPDATE",
        targetType: "equipment",
        targetId: id,
        metadata: {
          before: equipmentView(before),
          after: equipmentView(updated),
          changed: Object.keys(input),
        },
      });
      return updated;
    });
    return equipmentView(row);
  }

  async disable(id: string, actor: AdminActor): Promise<EquipmentView> {
    const before = await this.prisma.equipment.findUnique({ where: { id } });
    if (!before) throw new AppError("NOT_FOUND", "There is no equipment with this id.");
    if (!before.isActive) return equipmentView(before);

    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.equipment.update({ where: { id }, data: { isActive: false } });
      await this.audit.record(tx, actor, {
        action: "EQUIPMENT_DISABLE",
        targetType: "equipment",
        targetId: id,
        metadata: { before: equipmentView(before), after: equipmentView(updated) },
      });
      return updated;
    });
    return equipmentView(row);
  }

  async buy(
    playerId: string,
    equipmentId: string,
    now: Date = new Date(),
  ): Promise<EquipmentPurchaseResult> {
    const { settings } = await this.config.load();
    if (!settings.shopEnabled) {
      throw new AppError("ACTION_NOT_ALLOWED", "The shop is closed right now.");
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({
        where: { id: playerId },
        select: { id: true, level: true, money: true, bannedAt: true },
      });
      if (!player) throw new AppError("NOT_FOUND", "Create your account first with /start.");
      if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");

      const equipment = await tx.equipment.findUnique({ where: { id: equipmentId } });
      if (!equipment || !equipment.isActive) {
        throw new AppError("NOT_FOUND", "There is no equipment with this id.");
      }
      if (player.level < equipment.requiredLevel) {
        throw new AppError(
          "ACTION_NOT_ALLOWED",
          `You need level ${equipment.requiredLevel} for that pickaxe.`,
        );
      }

      const owned = await tx.playerEquipment.findUnique({
        where: { playerId_equipmentId: { playerId, equipmentId } },
      });
      if (owned) throw new AppError("ALREADY_OWNED");

      let money = player.money;
      if (equipment.price > 0) {
        const paid = await this.economy.applyMoneyTx(tx, {
          playerId,
          amount: -equipment.price,
          type: "PURCHASE",
          description: `Bought ${equipment.name}`,
          now,
        });
        money = paid.balanceAfter;
      }

      await tx.playerEquipment.create({
        data: { playerId, equipmentId, acquiredAt: now },
      });
      await tx.player.update({
        where: { id: playerId },
        data: { currentEquipmentId: equipmentId, lastActiveAt: now },
      });

      return { equipment: equipmentView(equipment), money, equipped: true };
    });
  }

  async equip(playerId: string, equipmentId: string): Promise<EquipmentView> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({
        where: { id: playerId },
        select: { id: true, bannedAt: true },
      });
      if (!player) throw new AppError("NOT_FOUND", "Create your account first with /start.");
      if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");

      const owned = await tx.playerEquipment.findUnique({
        where: { playerId_equipmentId: { playerId, equipmentId } },
        include: { equipment: true },
      });
      if (!owned) throw new AppError("NOT_FOUND", "You do not own that pickaxe.");
      if (!owned.equipment.isActive) {
        throw new AppError("ACTION_NOT_ALLOWED", "This pickaxe is no longer available.");
      }
      await tx.player.update({
        where: { id: playerId },
        data: { currentEquipmentId: equipmentId },
      });
      return equipmentView(owned.equipment);
    });
  }

  getEquippedEquipment(row: Equipment | null): EquipmentView | null {
    return row ? equipmentView(row) : null;
  }
}
