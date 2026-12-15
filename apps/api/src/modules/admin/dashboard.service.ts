import { Injectable } from "@nestjs/common";
import {
  ANALYTICS_DAYS,
  PLAYER_ACTIVE_WINDOW_DAYS,
  type AnalyticsPoint,
  type AnalyticsResponse,
  type DashboardOverview,
  type ItemRarity,
} from "@tycoon/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { BotStatusService } from "../bot/bot-status.service";
import { playerSummary, transactionView } from "../game/mappers";

function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function dayRange(days: number): { keys: string[]; since: Date } {
  const today = new Date();
  const midnight = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  const since = new Date(midnight.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const keys: string[] = [];
  for (let i = 0; i < days; i += 1) {
    keys.push(dateKey(new Date(since.getTime() + i * 24 * 60 * 60 * 1000)));
  }
  return { keys, since };
}

function fill(points: Map<string, number>, keys: string[]): AnalyticsPoint[] {
  return keys.map((date) => ({ date, count: points.get(date) ?? 0 }));
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly botStatus: BotStatusService,
  ) {}

  async overview(): Promise<DashboardOverview> {
    const activeCutoff = new Date(
      Date.now() - PLAYER_ACTIVE_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    );
    let databaseUp = true;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      databaseUp = false;
    }

    const [
      totalPlayers,
      activePlayers,
      money,
      items,
      totalMiningOperations,
      totalTransactions,
      recentRegistrations,
      recentTransactions,
      discordConnected,
    ] = await Promise.all([
      this.prisma.player.count(),
      this.prisma.player.count({ where: { lastActiveAt: { gte: activeCutoff } } }),
      this.prisma.player.aggregate({ _sum: { money: true } }),
      this.prisma.inventory.aggregate({ _sum: { quantity: true } }),
      this.prisma.miningOperation.count(),
      this.prisma.transaction.count(),
      this.prisma.player.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          discordId: true,
          username: true,
          displayName: true,
          money: true,
          xp: true,
          level: true,
          bannedAt: true,
          lastActiveAt: true,
          createdAt: true,
        },
      }),
      this.prisma.transaction.findMany({
        include: { player: { select: { discordId: true, username: true } } },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      this.botStatus.isConnected(),
    ]);

    return {
      totalPlayers,
      activePlayers,
      totalMoneyInCirculation: money._sum.money ?? 0,
      totalItemsInCirculation: items._sum.quantity ?? 0,
      totalMiningOperations,
      totalTransactions,
      recentRegistrations: recentRegistrations.map(playerSummary),
      recentTransactions: recentTransactions.map(transactionView),
      systemHealth: {
        database: databaseUp ? "up" : "down",
        discordConnected,
      },
    };
  }

  async analytics(days: number = ANALYTICS_DAYS): Promise<AnalyticsResponse> {
    const { keys, since } = dayRange(days);

    const [
      registrationRows,
      activeRows,
      miningRows,
      volumeRows,
      flowRows,
      itemGroups,
      items,
    ] = await Promise.all([
      this.prisma.$queryRaw<{ date: string; count: number }[]>`
        SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
               COUNT(*)::int AS count
        FROM "player"
        WHERE created_at >= ${since}
        GROUP BY 1
        ORDER BY 1
      `,
      this.prisma.$queryRaw<{ date: string; count: number }[]>`
        SELECT to_char(date_trunc('day', activity.created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
               COUNT(DISTINCT activity.player_id)::int AS count
        FROM (
          SELECT player_id, created_at FROM "transaction" WHERE created_at >= ${since}
          UNION ALL
          SELECT player_id, created_at FROM mining_operation WHERE created_at >= ${since}
        ) AS activity
        GROUP BY 1
        ORDER BY 1
      `,
      this.prisma.$queryRaw<{ date: string; count: number }[]>`
        SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
               COUNT(*)::int AS count
        FROM mining_operation
        WHERE created_at >= ${since}
        GROUP BY 1
        ORDER BY 1
      `,
      this.prisma.$queryRaw<{ date: string; count: number; volume: number }[]>`
        SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
               COUNT(*)::int AS count,
               COALESCE(SUM(ABS(amount)), 0)::int AS volume
        FROM "transaction"
        WHERE created_at >= ${since}
        GROUP BY 1
        ORDER BY 1
      `,
      this.prisma.$queryRaw<{ date: string; netFlow: number; transactions: number }[]>`
        SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
               COALESCE(SUM(amount), 0)::int AS "netFlow",
               COUNT(*)::int AS transactions
        FROM "transaction"
        WHERE created_at >= ${since}
        GROUP BY 1
        ORDER BY 1
      `,
      this.prisma.inventory.groupBy({
        by: ["itemId"],
        _sum: { quantity: true },
      }),
      this.prisma.item.findMany({
        select: { id: true, name: true, rarity: true, emojiName: true },
      }),
    ]);

    const byDate = <T extends { date: string }>(rows: T[]) =>
      new Map(rows.map((row) => [row.date, row]));

    const volumeMap = byDate(volumeRows);
    const flowMap = byDate(flowRows);
    const itemMap = new Map(items.map((item) => [item.id, item]));

    const itemDistribution = itemGroups
      .map((group) => {
        const item = itemMap.get(group.itemId);
        return {
          itemId: group.itemId,
          name: item?.name ?? group.itemId,
          rarity: (item?.rarity ?? "COMMON") as ItemRarity,
          emojiName: item?.emojiName ?? group.itemId,
          quantity: group._sum.quantity ?? 0,
        };
      })
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 12);

    return {
      days,
      registrations: fill(
        new Map(registrationRows.map((row) => [row.date, row.count])),
        keys,
      ),
      activePlayers: fill(
        new Map(activeRows.map((row) => [row.date, row.count])),
        keys,
      ),
      miningActivity: fill(
        new Map(miningRows.map((row) => [row.date, row.count])),
        keys,
      ),
      transactionVolume: keys.map((date) => {
        const row = volumeMap.get(date);
        return { date, count: row?.count ?? 0, volume: row?.volume ?? 0 };
      }),
      moneyCirculation: keys.map((date) => {
        const row = flowMap.get(date);
        return { date, netFlow: row?.netFlow ?? 0, transactions: row?.transactions ?? 0 };
      }),
      itemDistribution,
    };
  }
}
