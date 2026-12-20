import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type {
  PlayerActivityItemView,
  SystemAnalysisEntry,
  SystemAnalysisItemRow,
  SystemAnalysisQueryInput,
  SystemAnalysisView,
} from "@tycoon/shared";
import { PrismaService } from "../../prisma/prisma.service";

// Admin "System Analysis": tracked mining and exploration activity from player_activity_log.

function activityItems(value: Prisma.JsonValue): PlayerActivityItemView[] {
  if (!Array.isArray(value)) return [];
  const items: PlayerActivityItemView[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as { itemId?: unknown; itemName?: unknown; emojiName?: unknown; quantity?: unknown };
    if (typeof row.itemId !== "string" || typeof row.quantity !== "number") continue;
    items.push({
      itemId: row.itemId,
      itemName: typeof row.itemName === "string" ? row.itemName : row.itemId,
      emojiName: typeof row.emojiName === "string" ? row.emojiName : row.itemId,
      quantity: row.quantity,
    });
  }
  return items;
}

@Injectable()
export class SystemAnalysisService {
  constructor(private readonly prisma: PrismaService) {}

  async activity(query: SystemAnalysisQueryInput): Promise<SystemAnalysisView> {
    const where = { action: query.action };
    const [source, rows, total] = await Promise.all([
      this.prisma.playerActivityLog.findMany({
        where,
        select: { playerId: true, xp: true, items: true },
      }),
      this.prisma.playerActivityLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { player: { select: { username: true, displayName: true } } },
      }),
      this.prisma.playerActivityLog.count({ where }),
    ]);

    const byItem = new Map<string, SystemAnalysisItemRow>();
    const players = new Set<string>();
    let itemsCollected = 0;
    let xpEarned = 0;
    for (const entry of source) {
      players.add(entry.playerId);
      xpEarned += entry.xp;
      for (const item of activityItems(entry.items)) {
        const current = byItem.get(item.itemId);
        byItem.set(item.itemId, {
          itemId: item.itemId,
          itemName: item.itemName,
          emojiName: item.emojiName,
          quantity: (current?.quantity ?? 0) + item.quantity,
          actions: (current?.actions ?? 0) + 1,
        });
        itemsCollected += item.quantity;
      }
    }

    const items: SystemAnalysisEntry[] = rows.map((row) => ({
      id: row.id,
      action: row.action as "MINING" | "EXPLORATION",
      playerId: row.playerId,
      playerName: row.player.username ?? (row.player.displayName || "Miner"),
      items: activityItems(row.items),
      xp: row.xp,
      createdAt: row.createdAt.toISOString(),
    }));

    return {
      action: query.action,
      summary: {
        totalActions: total,
        players: players.size,
        itemsCollected,
        xpEarned,
        byItem: [...byItem.values()].sort((a, b) => b.quantity - a.quantity),
      },
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }
}
