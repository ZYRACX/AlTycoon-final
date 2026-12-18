import { Injectable } from "@nestjs/common";
import type { Prisma, TransactionType } from "@prisma/client";
import {
  MAX_MONEY,
  type BalanceAdjustmentInput,
  type EconomyOverview,
  type EconomyStatistics,
  type Paginated,
  type TransactionListQueryInput,
  type TransactionView,
} from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import { AuditService } from "../audit.service";
import { GameConfigService } from "../config/game-config.service";
import type { AdminActor, Tx } from "../game.types";
import { transactionView } from "../mappers";

export type SellLine = {
  itemId: string;
  name: string;
  quantity: number;
  amount: number;
};

export type SellResult = {
  sold: SellLine[];
  totalQuantity: number;
  amount: number;
  balanceAfter: number;
};

// Keeps a computed sale value inside the PostgreSQL Int range and JS safe integers.
function saleAmount(sellPrice: number, multiplier: number, quantity: number): number {
  const raw = sellPrice * multiplier * quantity;
  if (!Number.isFinite(raw) || raw < 0 || raw > MAX_MONEY) {
    throw new AppError("ACTION_NOT_ALLOWED", "The sale amount is too large.");
  }
  const amount = Math.floor(raw);
  if (!Number.isSafeInteger(amount)) {
    throw new AppError("ACTION_NOT_ALLOWED", "The sale amount is too large.");
  }
  return amount;
}

@Injectable()
export class EconomyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: GameConfigService,
    private readonly audit: AuditService,
  ) {}

  // Changes a balance inside the caller's transaction. Locks the player row first
  // so two economic writes cannot race. Never lets a balance go below zero.
  async applyMoneyTx(
    tx: Tx,
    params: {
      playerId: string;
      amount: number;
      type: TransactionType;
      description: string;
      now?: Date;
    },
  ): Promise<{ balanceAfter: number; transactionId: string }> {
    await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${params.playerId}::uuid FOR UPDATE`;
    const player = await tx.player.findUnique({
      where: { id: params.playerId },
      select: { id: true, money: true, bannedAt: true },
    });
    if (!player) throw new AppError("NOT_FOUND", "There is no player with this id.");

    if (
      !Number.isInteger(params.amount) ||
      params.amount < -MAX_MONEY ||
      params.amount > MAX_MONEY
    ) {
      throw new AppError("VALIDATION_FAILED", "The amount is out of range.");
    }
    const rawBalance = player.money + params.amount;
    if (rawBalance < 0) throw new AppError("INSUFFICIENT_FUNDS");
    if (!Number.isSafeInteger(rawBalance) || rawBalance > MAX_MONEY) {
      throw new AppError("ACTION_NOT_ALLOWED", "This would make the balance too large.");
    }
    const balanceAfter = rawBalance;

    await tx.player.update({
      where: { id: params.playerId },
      data: {
        money: balanceAfter,
        lastActiveAt: params.now ?? new Date(),
      },
    });

    const transaction = await tx.transaction.create({
      data: {
        playerId: params.playerId,
        type: params.type,
        amount: params.amount,
        balanceAfter,
        description: params.description,
      },
    });

    await tx.playerStats.upsert({
      where: { playerId: params.playerId },
      create: {
        playerId: params.playerId,
        totalMoneyEarned: Math.max(0, params.amount),
        totalMoneySpent: Math.max(0, -params.amount),
      },
      update: {
        ...(params.amount >= 0
          ? { totalMoneyEarned: { increment: params.amount } }
          : { totalMoneySpent: { increment: -params.amount } }),
      },
    });

    return { balanceAfter, transactionId: transaction.id };
  }

  // Sells a quantity of one item (all of that item when quantity is omitted).
  async sellItem(
    playerId: string,
    itemId: string,
    quantity?: number,
    now: Date = new Date(),
  ): Promise<SellResult> {
    const { settings } = await this.config.load();

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({
        where: { id: playerId },
        select: { id: true, bannedAt: true },
      });
      if (!player) throw new AppError("NOT_FOUND", "Create your account first with /start.");
      if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");

      const row = await tx.inventory.findUnique({
        where: { playerId_itemId: { playerId, itemId } },
        include: { item: true },
      });
      if (!row || row.quantity <= 0) throw new AppError("INSUFFICIENT_ITEMS");
      if (row.item.sellPrice <= 0) {
        throw new AppError("ACTION_NOT_ALLOWED", "This item cannot be sold.");
      }

      const sellQuantity = quantity === undefined ? row.quantity : quantity;
      if (!Number.isInteger(sellQuantity) || sellQuantity <= 0 || sellQuantity > row.quantity) {
        throw new AppError("INSUFFICIENT_ITEMS");
      }

      const amount = saleAmount(row.item.sellPrice, settings.sellMultiplier, sellQuantity);
      const remaining = row.quantity - sellQuantity;
      if (remaining === 0) {
        await tx.inventory.delete({ where: { id: row.id } });
      } else {
        await tx.inventory.update({ where: { id: row.id }, data: { quantity: remaining } });
      }

      const money = await this.applyMoneyTx(tx, {
        playerId,
        amount,
        type: "SELL",
        description: `Sold ${sellQuantity}x ${row.item.name}`,
        now,
      });

      return {
        sold: [{ itemId: row.item.id, name: row.item.name, quantity: sellQuantity, amount }],
        totalQuantity: sellQuantity,
        amount,
        balanceAfter: money.balanceAfter,
      };
    });
  }

  // Sells every item in the inventory that has a sell price above zero.
  async sellAll(playerId: string, now: Date = new Date()): Promise<SellResult> {
    const { settings } = await this.config.load();

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({
        where: { id: playerId },
        select: { id: true, bannedAt: true },
      });
      if (!player) throw new AppError("NOT_FOUND", "Create your account first with /start.");
      if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");

      const rows = await tx.inventory.findMany({
        where: { playerId, quantity: { gt: 0 } },
        include: { item: true },
      });
      const eligible = rows.filter((row) => row.item.sellPrice > 0);
      if (eligible.length === 0) {
        throw new AppError("INSUFFICIENT_ITEMS", "You have nothing to sell.");
      }

      const sold: SellLine[] = eligible.map((row) => ({
        itemId: row.item.id,
        name: row.item.name,
        quantity: row.quantity,
        amount: saleAmount(row.item.sellPrice, settings.sellMultiplier, row.quantity),
      }));
      let amount = 0;
      for (const line of sold) {
        if (line.amount > MAX_MONEY - amount) {
          throw new AppError("ACTION_NOT_ALLOWED", "The sale amount is too large.");
        }
        amount += line.amount;
      }
      const totalQuantity = sold.reduce((sum, line) => sum + line.quantity, 0);

      await tx.inventory.deleteMany({
        where: { playerId, itemId: { in: eligible.map((row) => row.itemId) } },
      });

      const money = await this.applyMoneyTx(tx, {
        playerId,
        amount,
        type: "SELL",
        description: `Sold ${totalQuantity} items (${sold.length} types)`,
        now,
      });

      return { sold, totalQuantity, amount, balanceAfter: money.balanceAfter };
    });
  }

  async adjustBalance(
    playerId: string,
    input: BalanceAdjustmentInput,
    actor: AdminActor,
  ): Promise<{ playerId: string; balanceAfter: number; amount: number }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const before = await tx.player.findUnique({
        where: { id: playerId },
        select: { money: true },
      });
      if (!before) throw new AppError("NOT_FOUND", "There is no player with this id.");

      const money = await this.applyMoneyTx(tx, {
        playerId,
        amount: input.amount,
        type: "ADMIN_ADJUSTMENT",
        description: `Admin adjustment: ${input.reason}`,
      });

      await this.audit.record(tx, actor, {
        action: "BALANCE_ADJUSTMENT",
        targetType: "player",
        targetId: playerId,
        metadata: {
          amount: input.amount,
          before: before.money,
          after: money.balanceAfter,
        },
        reason: input.reason,
      });

      return { playerId, balanceAfter: money.balanceAfter, amount: input.amount };
    });
  }

  async listTransactions(
    query: TransactionListQueryInput,
  ): Promise<Paginated<TransactionView>> {
    const where: Prisma.TransactionWhereInput = {
      ...(query.type ? { type: query.type } : {}),
      ...(query.playerId ? { playerId: query.playerId } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        include: { player: { select: { discordId: true, username: true } } },
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return {
      items: rows.map(transactionView),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async overview(): Promise<EconomyOverview> {
    const [money, positive, negative, transactionCount, recent] = await Promise.all([
      this.prisma.player.aggregate({
        _sum: { money: true },
        _avg: { money: true },
        _max: { money: true },
        _count: { _all: true },
      }),
      this.prisma.transaction.aggregate({
        where: { amount: { gt: 0 } },
        _sum: { amount: true },
      }),
      this.prisma.transaction.aggregate({
        where: { amount: { lt: 0 } },
        _sum: { amount: true },
      }),
      this.prisma.transaction.count(),
      this.prisma.transaction.findMany({
        include: { player: { select: { discordId: true, username: true } } },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
    ]);

    const totalMoneySupply = money._sum.money ?? 0;
    return {
      totalMoneySupply,
      moneyGenerated: positive._sum.amount ?? 0,
      moneyRemoved: Math.abs(negative._sum.amount ?? 0),
      totalPlayerWealth: totalMoneySupply,
      averageBalance: Math.round(money._avg.money ?? 0),
      highestBalance: money._max.money ?? 0,
      transactionCount,
      recentTransactions: recent.map(transactionView),
    };
  }

  async statistics(days = 14): Promise<EconomyStatistics> {
    const since = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
    const [byTypeRows, dailyRows] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ["type"],
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.$queryRaw<{ date: string; count: number; volume: number }[]>`
        SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
               COUNT(*)::int AS count,
               COALESCE(SUM(ABS(amount)), 0)::double precision AS volume
        FROM "transaction"
        WHERE created_at >= ${since}
        GROUP BY 1
        ORDER BY 1
      `,
    ]);

    return {
      byType: byTypeRows.map((row) => ({
        type: row.type,
        count: row._count._all,
        total: row._sum.amount ?? 0,
      })),
      daily: dailyRows.map((row) => ({
        date: row.date,
        count: row.count,
        volume: Number(row.volume),
      })),
    };
  }
}
