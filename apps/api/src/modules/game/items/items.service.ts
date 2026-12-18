import { Injectable } from "@nestjs/common";
import type { Item, Prisma } from "@prisma/client";
import type {
  InventoryListQueryInput,
  ItemCreateInput,
  ItemListQueryInput,
  ItemUpdateInput,
  ItemSource,
  ItemView,
  Paginated,
} from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import { AuditService } from "../audit.service";
import { GameConfigService } from "../config/game-config.service";
import { type AdminActor, isUniqueViolation } from "../game.types";
import { itemView } from "../mappers";

@Injectable()
export class ItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: GameConfigService,
  ) {}

  async list(query: ItemListQueryInput): Promise<Paginated<ItemView>> {
    const where: Prisma.ItemWhereInput = {
      ...(query.query
        ? {
            OR: [
              { id: { contains: query.query, mode: "insensitive" } },
              { name: { contains: query.query, mode: "insensitive" } },
              { description: { contains: query.query, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.rarity ? { rarity: query.rarity } : {}),
      ...(query.active ? { isActive: query.active === "true" } : {}),
    };

    const orderBy: Prisma.ItemOrderByWithRelationInput = {
      [query.sortBy]: query.sortDir,
    };

    const [rows, total] = await Promise.all([
      this.prisma.item.findMany({
        where,
        orderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.item.count({ where }),
    ]);

    return {
      items: rows.map(itemView),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async listActive(): Promise<ItemView[]> {
    const rows = await this.prisma.item.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    });
    return rows.map(itemView);
  }

  async get(id: string): Promise<ItemView> {
    const row = await this.prisma.item.findUnique({ where: { id } });
    if (!row) throw new AppError("NOT_FOUND", "There is no item with this id.");
    return itemView(row);
  }

  async create(input: ItemCreateInput, actor: AdminActor): Promise<ItemView> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const row = await tx.item.create({
          data: { ...input, obtainedFrom: (input.obtainedFrom ?? []) as ItemSource[] },
        });
        await this.config.syncItemSourcesTx(tx, row.id, [], row.obtainedFrom as ItemSource[]);
        await this.audit.record(tx, actor, {
          action: "ITEM_CREATE",
          targetType: "item",
          targetId: row.id,
          metadata: { after: itemView(row) },
        });
        return row;
      });
      this.config.invalidate();
      return itemView(created);
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError("ITEM_EXISTS");
      throw error;
    }
  }

  async update(id: string, input: ItemUpdateInput, actor: AdminActor): Promise<ItemView> {
    const before = await this.prisma.item.findUnique({ where: { id } });
    if (!before) throw new AppError("NOT_FOUND", "There is no item with this id.");

    if (input.maxStack !== undefined || input.stackable !== undefined) {
      const nextStackable = input.stackable ?? before.stackable;
      const nextLimit = nextStackable ? (input.maxStack ?? before.maxStack) : 1;
      const activeJob = await this.prisma.manufacturingJob.findFirst({
        where: { outputItemId: id, outputQuantity: { gt: nextLimit } },
        select: { outputQuantity: true },
      });
      if (activeJob) {
        throw new AppError(
          "VALIDATION_FAILED",
          `This item is the output of a running job with quantity ${activeJob.outputQuantity}, above the new stack limit of ${nextLimit}.`,
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.item.update({
        where: { id },
        data: {
          ...input,
          ...(input.obtainedFrom !== undefined
            ? { obtainedFrom: input.obtainedFrom as ItemSource[] }
            : {}),
        },
      });
      if (input.obtainedFrom !== undefined) {
        await this.config.syncItemSourcesTx(
          tx,
          id,
          before.obtainedFrom as ItemSource[],
          row.obtainedFrom as ItemSource[],
        );
      }
      await this.audit.record(tx, actor, {
        action: "ITEM_UPDATE",
        targetType: "item",
        targetId: id,
        metadata: {
          before: itemView(before),
          after: itemView(row),
          changed: Object.keys(input),
        },
      });
      return row;
    });
    this.config.invalidate();
    return itemView(updated);
  }

  // Delete is a soft disable: inventory and transaction history keep their rows.
  async disable(id: string, actor: AdminActor): Promise<ItemView> {
    const before = await this.prisma.item.findUnique({ where: { id } });
    if (!before) throw new AppError("NOT_FOUND", "There is no item with this id.");
    if (!before.isActive) return itemView(before);

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.item.update({ where: { id }, data: { isActive: false } });
      await this.audit.record(tx, actor, {
        action: "ITEM_DISABLE",
        targetType: "item",
        targetId: id,
        metadata: { before: itemView(before), after: itemView(row) },
      });
      return row;
    });
    return itemView(updated);
  }

  async listInventoryAdmin(
    query: InventoryListQueryInput,
  ): Promise<Paginated<import("@tycoon/shared").InventoryAdminRow>> {
    const where: Prisma.InventoryWhereInput = {
      quantity: { gt: 0 },
      ...(query.playerId ? { playerId: query.playerId } : {}),
      ...(query.query
        ? {
            OR: [
              { itemId: { contains: query.query, mode: "insensitive" } },
              { item: { name: { contains: query.query, mode: "insensitive" } } },
              { player: { discordId: { contains: query.query, mode: "insensitive" } } },
              { player: { username: { contains: query.query, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.inventory.findMany({
        where,
        include: { item: true, player: { select: { discordId: true, username: true } } },
        orderBy: { updatedAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.inventory.count({ where }),
    ]);

    return {
      items: rows.map((row: {
        id: string;
        playerId: string;
        itemId: string;
        quantity: number;
        updatedAt: Date;
        item: Item;
        player: { discordId: string; username: string | null };
      }) => ({
        id: row.id,
        playerId: row.playerId,
        discordId: row.player.discordId,
        username: row.player.username,
        itemId: row.itemId,
        itemName: row.item.name,
        emojiName: row.item.emojiName,
        category: row.item.category,
        rarity: row.item.rarity,
        quantity: row.quantity,
        updatedAt: row.updatedAt.toISOString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }
}
