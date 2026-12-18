import { Injectable } from "@nestjs/common";
import type { Item, Prisma } from "@prisma/client";
import type {
  AuditLogView,
  InventoryHistoryQueryInput,
  InventoryView,
  Paginated,
  PlayerItemChangeInput,
  InventoryUpgradeResult,
} from "@tycoon/shared";
import { INVENTORY_CAPACITY_UPGRADES } from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import { AuditService } from "../audit.service";
import { GameConfigService } from "../config/game-config.service";
import type { AdminActor, Tx } from "../game.types";
import { inventoryEntryView } from "../mappers";

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: GameConfigService,
    private readonly audit: AuditService,
  ) {}

  async getInventory(playerId: string): Promise<InventoryView> {
    const [rows, settings, player] = await Promise.all([
      this.prisma.inventory.findMany({
        where: { playerId, quantity: { gt: 0 } },
        include: { item: true },
        orderBy: { itemId: "asc" },
      }),
      this.config.getSettings(),
      this.prisma.player.findUnique({ where: { id: playerId }, select: { inventoryCapacityBonus: true } }),
    ]);

    const entries = rows.map(inventoryEntryView);
    return {
      entries,
      totalQuantity: entries.reduce((sum, entry) => sum + entry.quantity, 0),
      capacity: settings.inventoryCapacity + (player?.inventoryCapacityBonus ?? 0),
    };
  }

  async quantityOf(tx: Tx, playerId: string, itemId: string): Promise<number> {
    const row = await tx.inventory.findUnique({
      where: { playerId_itemId: { playerId, itemId } },
      select: { quantity: true },
    });
    return row?.quantity ?? 0;
  }

  // Adds items inside the caller's transaction. Checks capacity and stack size.
  async addItemTx(
    tx: Tx,
    playerId: string,
    item: Item,
    quantity: number,
    capacity: number,
  ): Promise<number> {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError("VALIDATION_FAILED", "The quantity must be a positive number.");
    }
    const row = await tx.inventory.findUnique({
      where: { playerId_itemId: { playerId, itemId: item.id } },
    });
    const total = await tx.inventory.aggregate({
      where: { playerId },
      _sum: { quantity: true },
    });
    const currentTotal = total._sum.quantity ?? 0;
    const player = await tx.player.findUnique({ where: { id: playerId }, select: { inventoryCapacityBonus: true } });
    const effectiveCapacity = capacity + (player?.inventoryCapacityBonus ?? 0);
    if (currentTotal + quantity > effectiveCapacity) throw new AppError("INVENTORY_FULL");

    const limit = item.stackable ? item.maxStack : 1;
    const next = (row?.quantity ?? 0) + quantity;
    if (next > limit) {
      throw new AppError("INVENTORY_FULL", "That stack is already at its limit.");
    }

    await tx.inventory.upsert({
      where: { playerId_itemId: { playerId, itemId: item.id } },
      create: { playerId, itemId: item.id, quantity },
      update: { quantity: next },
    });
    return next;
  }

  async upgradeCapacity(playerId: string): Promise<InventoryUpgradeResult> {
    const settings = await this.config.getSettings();
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (!player) throw new AppError("NOT_FOUND", "Create your account first with /start.");
      if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");
      const tier = INVENTORY_CAPACITY_UPGRADES[player.inventoryUpgradeLevel];
      if (!tier) throw new AppError("ACTION_NOT_ALLOWED", "Your inventory is already at its maximum capacity.");
      if (player.money < tier.moneyCost) throw new AppError("INSUFFICIENT_FUNDS");
      await this.removeItemTx(tx, playerId, tier.itemId, tier.itemQuantity);
      const previousCapacity = settings.inventoryCapacity + player.inventoryCapacityBonus;
      const capacity = previousCapacity + tier.capacityIncrease;
      const updated = await tx.player.update({
        where: { id: playerId },
        data: { money: { decrement: tier.moneyCost }, inventoryCapacityBonus: { increment: tier.capacityIncrease }, inventoryUpgradeLevel: { increment: 1 }, lastActiveAt: new Date() },
      });
      await tx.transaction.create({ data: { playerId, type: "PURCHASE", amount: -tier.moneyCost, balanceAfter: updated.money, description: `Inventory capacity upgrade (+${tier.capacityIncrease})` } });
      await tx.playerStats.upsert({
        where: { playerId },
        create: { playerId, totalMoneySpent: tier.moneyCost },
        update: { totalMoneySpent: { increment: tier.moneyCost } },
      });
      const next = INVENTORY_CAPACITY_UPGRADES[player.inventoryUpgradeLevel + 1];
      return { capacity, previousCapacity, moneySpent: tier.moneyCost, itemId: tier.itemId, itemName: tier.itemName, itemQuantity: tier.itemQuantity, nextUpgrade: next ?? null };
    });
  }

  async removeItemTx(tx: Tx, playerId: string, itemId: string, quantity: number): Promise<number> {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError("VALIDATION_FAILED", "The quantity must be a positive number.");
    }
    const row = await tx.inventory.findUnique({
      where: { playerId_itemId: { playerId, itemId } },
    });
    if (!row || row.quantity < quantity) throw new AppError("INSUFFICIENT_ITEMS");
    const next = row.quantity - quantity;
    if (next === 0) {
      await tx.inventory.delete({ where: { id: row.id } });
    } else {
      await tx.inventory.update({ where: { id: row.id }, data: { quantity: next } });
    }
    return next;
  }

  // Administrative grant (quantity > 0) or removal (quantity < 0), with an audit row.
  async adminChange(
    playerId: string,
    input: PlayerItemChangeInput,
    actor: AdminActor,
  ): Promise<{ playerId: string; itemId: string; quantity: number; balance: number }> {
    const settings = await this.config.getSettings();

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({ where: { id: playerId }, select: { id: true } });
      if (!player) throw new AppError("NOT_FOUND", "There is no player with this id.");

      const item = await tx.item.findUnique({ where: { id: input.itemId } });
      if (!item) throw new AppError("NOT_FOUND", "There is no item with this id.");

      const before = await this.quantityOf(tx, playerId, input.itemId);
      let after: number;
      if (input.quantity > 0) {
        if (!item.isActive) {
          throw new AppError("ACTION_NOT_ALLOWED", "This item is disabled. Enable it first.");
        }
        after = await this.addItemTx(tx, playerId, item, input.quantity, settings.inventoryCapacity);
      } else {
        after = await this.removeItemTx(tx, playerId, input.itemId, -input.quantity);
      }

      await this.audit.record(tx, actor, {
        action: input.quantity > 0 ? "ITEM_GRANT" : "ITEM_REMOVE",
        targetType: "player",
        targetId: playerId,
        metadata: {
          itemId: item.id,
          itemName: item.name,
          quantity: input.quantity,
          before,
          after,
        },
        reason: input.reason,
      });

      return { playerId, itemId: item.id, quantity: after, balance: after - before };
    });
  }

  async history(query: InventoryHistoryQueryInput): Promise<Paginated<AuditLogView>> {
    const where: Prisma.AuditLogWhereInput = {
      action: { in: ["ITEM_GRANT", "ITEM_REMOVE"] },
      ...(query.playerId ? { targetId: query.playerId } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        administratorId: row.administratorId,
        adminUsername: row.adminUsername,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        metadata:
          row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
            ? (row.metadata as Record<string, unknown>)
            : null,
        reason: row.reason,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }
}
