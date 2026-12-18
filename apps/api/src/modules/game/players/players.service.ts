import { Injectable } from "@nestjs/common";
import type { Equipment, Player, PlayerStats, Prisma } from "@prisma/client";
import {
  DEFAULT_EQUIPMENT_ID,
  STARTING_LEVEL,
  STARTING_XP,
  type LeaderboardQueryInput,
  type Paginated,
  type PlayerDetail,
  type PlayerActivityView,
  type PlayerActivityQueryInput,
  type PlayerListQueryInput,
  type PlayerProfile,
  type PlayerSummary,
  type PlayerUpdateInput,
} from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import { AuditService } from "../audit.service";
import { GameConfigService } from "../config/game-config.service";
import { EquipmentService } from "../equipment/equipment.service";
import { type AdminActor, isUniqueViolation } from "../game.types";
import { LevelingService } from "../leveling/leveling.service";
import {
  iso,
  miningOperationView,
  playerProfile,
  playerSummary,
  transactionView,
} from "../mappers";
import { InventoryService } from "../inventory/inventory.service";

type PlayerWithProfile = Player & {
  currentEquipment: Equipment | null;
  stats: PlayerStats | null;
};

const PROFILE_INCLUDE = {
  currentEquipment: true,
  stats: true,
} as const;

@Injectable()
export class PlayersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: GameConfigService,
    private readonly leveling: LevelingService,
    private readonly inventory: InventoryService,
    private readonly equipment: EquipmentService,
    private readonly audit: AuditService,
  ) {}

  // One global player account per Discord user. Creates the starter account and
  // its registration transaction on first use.
  async findOrCreateByDiscord(
    discordId: string,
    username: string | null,
    displayName: string | null,
    now: Date = new Date(),
  ): Promise<{ player: PlayerWithProfile; created: boolean }> {
    const existing = await this.prisma.player.findUnique({
      where: { discordId },
      include: PROFILE_INCLUDE,
    });

    if (existing) {
      const data: Prisma.PlayerUpdateInput = { lastActiveAt: now };
      if (username && username !== existing.username) data.username = username;
      if (displayName && displayName !== existing.displayName) data.displayName = displayName;
      const player = await this.prisma.player.update({
        where: { id: existing.id },
        data,
        include: PROFILE_INCLUDE,
      });
      return { player, created: false };
    }

    const settings = await this.config.getSettings();
    const startEquipment = await this.prisma.equipment.findUnique({
      where: { id: DEFAULT_EQUIPMENT_ID },
    });
    const equipmentId = startEquipment?.isActive ? startEquipment.id : null;

    try {
      const player = await this.prisma.$transaction(async (tx) => {
        const created = await tx.player.create({
          data: {
            discordId,
            username,
            displayName: displayName ?? username ?? "Miner",
            money: settings.startingMoney,
            xp: STARTING_XP,
            level: STARTING_LEVEL,
            currentEquipmentId: equipmentId,
            lastActiveAt: now,
            stats: { create: { totalMoneyEarned: settings.startingMoney } },
            ...(equipmentId
              ? { equipment: { create: { equipmentId, acquiredAt: now } } }
              : {}),
          },
          include: PROFILE_INCLUDE,
        });
        await tx.transaction.create({
          data: {
            playerId: created.id,
            type: "REGISTRATION",
            amount: settings.startingMoney,
            balanceAfter: settings.startingMoney,
            description: "Starting balance",
            createdAt: now,
          },
        });
        return created;
      });
      return { player, created: true };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Two commands from the same new user arrived together. Read the winner.
      const player = await this.prisma.player.findUniqueOrThrow({
        where: { discordId },
        include: PROFILE_INCLUDE,
      });
      return { player, created: false };
    }
  }

  async toProfile(row: PlayerWithProfile): Promise<PlayerProfile> {
    const settings = await this.config.getSettings();
    return playerProfile(
      row,
      this.leveling.xpToNext(row.level, settings.xpPerLevelBase),
    );
  }

  async getById(playerId: string): Promise<PlayerProfile> {
    const row = await this.prisma.player.findUnique({
      where: { id: playerId },
      include: PROFILE_INCLUDE,
    });
    if (!row) throw new AppError("NOT_FOUND", "There is no player with this id.");
    return this.toProfile(row);
  }

  async getByDiscordId(discordId: string): Promise<PlayerProfile> {
    const row = await this.prisma.player.findUnique({
      where: { discordId },
      include: PROFILE_INCLUDE,
    });
    if (!row) throw new AppError("NOT_FOUND", "Create your account first with /start.");
    return this.toProfile(row);
  }

  async adminList(query: PlayerListQueryInput): Promise<Paginated<PlayerSummary>> {
    const where: Prisma.PlayerWhereInput = {
      ...(query.query
        ? {
            OR: [
              ...(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.query)
                ? [{ id: query.query }]
                : []),
              { discordId: { contains: query.query, mode: "insensitive" } },
              { username: { contains: query.query, mode: "insensitive" } },
              { displayName: { contains: query.query, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.level !== undefined ? { level: query.level } : {}),
      ...(query.registeredFrom || query.registeredTo
        ? {
            createdAt: {
              ...(query.registeredFrom ? { gte: new Date(query.registeredFrom) } : {}),
              ...(query.registeredTo ? { lte: new Date(query.registeredTo) } : {}),
            },
          }
        : {}),
    };

    const sortKey: Prisma.PlayerOrderByWithRelationInput =
      query.sortBy === "balance"
        ? { money: query.sortDir }
        : query.sortBy === "xp"
          ? { xp: query.sortDir }
          : query.sortBy === "level"
            ? { level: query.sortDir }
            : query.sortBy === "lastActiveAt"
              ? { lastActiveAt: query.sortDir }
              : { createdAt: query.sortDir };

    const [rows, total] = await Promise.all([
      this.prisma.player.findMany({
        where,
        orderBy: [sortKey, { createdAt: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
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
      this.prisma.player.count({ where }),
    ]);

    return {
      items: rows.map(playerSummary),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async adminDetail(playerId: string): Promise<PlayerDetail> {
    const row = await this.prisma.player.findUnique({
      where: { id: playerId },
      include: PROFILE_INCLUDE,
    });
    if (!row) throw new AppError("NOT_FOUND", "There is no player with this id.");

    const [profile, inventory, equipment, transactions, mining, activitySource] = await Promise.all([
      this.toProfile(row),
      this.inventory.getInventory(playerId),
      this.equipment.ownedBy(playerId),
      this.prisma.transaction.findMany({
        where: { playerId },
        include: { player: { select: { discordId: true, username: true } } },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      this.prisma.miningOperation.findMany({
        where: { playerId },
        include: { item: true },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      this.prisma.playerActivityLog.findMany({ where: { playerId }, select: { action: true, xp: true, items: true } }),
    ]);

    const byItem = new Map<string, { itemId: string; itemName: string; emojiName: string; quantity: number; actions: number }>();
    let miningActions = 0;
    let explorationActions = 0;
    let itemsCollected = 0;
    let xpEarned = 0;
    for (const entry of activitySource) {
      if (entry.action === "MINING") miningActions += 1;
      if (entry.action === "EXPLORATION") explorationActions += 1;
      xpEarned += entry.xp;
      if (Array.isArray(entry.items)) {
        for (const value of entry.items) {
          if (typeof value !== "object" || value === null) continue;
          const item = value as { itemId?: unknown; itemName?: unknown; emojiName?: unknown; quantity?: unknown };
          if (typeof item.itemId !== "string" || typeof item.quantity !== "number") continue;
          const current = byItem.get(item.itemId);
          const itemName = typeof item.itemName === "string" ? item.itemName : item.itemId;
          const emojiName = typeof item.emojiName === "string" ? item.emojiName : item.itemId;
          byItem.set(item.itemId, { itemId: item.itemId, itemName, emojiName, quantity: (current?.quantity ?? 0) + item.quantity, actions: (current?.actions ?? 0) + 1 });
          itemsCollected += item.quantity;
        }
      }
    }
    return {
      player: profile,
      inventory,
      equipment,
      transactions: transactions.map(transactionView),
      recentMining: mining.map(miningOperationView),
      activity: {
        total: activitySource.length,
        summary: { miningActions, explorationActions, itemsCollected, xpEarned, byItem: [...byItem.values()].sort((a, b) => b.quantity - a.quantity) },
      },
    };
  }

  async adminActivity(playerId: string, query: PlayerActivityQueryInput) {
    const where = { playerId, ...(query.action ? { action: query.action } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.playerActivityLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
      this.prisma.playerActivityLog.count({ where }),
    ]);
    return {
      items: rows.map((entry) => ({ id: entry.id, action: entry.action as "MINING" | "EXPLORATION", items: Array.isArray(entry.items) ? entry.items as PlayerActivityView["items"] : [], xp: entry.xp, createdAt: entry.createdAt.toISOString() })),
      total, page: query.page, pageSize: query.pageSize, totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async adminUpdate(
    playerId: string,
    input: PlayerUpdateInput,
    actor: AdminActor,
  ): Promise<PlayerDetail> {
    if (
      actor.role === "MODERATOR" &&
      (input.username !== undefined || input.displayName !== undefined)
    ) {
      throw new AppError("NOT_ALLOWED", "Your admin role may not change player identity.");
    }
    const before = await this.prisma.player.findUnique({ where: { id: playerId } });
    if (!before) throw new AppError("NOT_FOUND", "There is no player with this id.");

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;

      const data: Prisma.PlayerUpdateInput = {};
      if (input.username !== undefined) data.username = input.username;
      if (input.displayName !== undefined) data.displayName = input.displayName;

      const identityChanged =
        (input.username !== undefined && input.username !== before.username) ||
        (input.displayName !== undefined && input.displayName !== before.displayName);
      if (identityChanged) {
        await tx.player.update({ where: { id: playerId }, data });
        await this.audit.record(tx, actor, {
          action: "PLAYER_UPDATE",
          targetType: "player",
          targetId: playerId,
          metadata: {
            before: { username: before.username, displayName: before.displayName },
            after: {
              username: input.username ?? before.username,
              displayName: input.displayName ?? before.displayName,
            },
          },
          reason: input.reason ?? null,
        });
      }

      if (input.banned !== undefined) {
        if (input.banned && !before.bannedAt) {
          await tx.player.update({
            where: { id: playerId },
            data: { bannedAt: now, banReason: input.reason ?? null },
          });
          await this.audit.record(tx, actor, {
            action: "PLAYER_RESTRICT",
            targetType: "player",
            targetId: playerId,
            metadata: { bannedAt: now.toISOString() },
            reason: input.reason ?? null,
          });
        } else if (!input.banned && before.bannedAt) {
          await tx.player.update({
            where: { id: playerId },
            data: { bannedAt: null, banReason: null },
          });
          await this.audit.record(tx, actor, {
            action: "PLAYER_UNRESTRICT",
            targetType: "player",
            targetId: playerId,
            metadata: { previousBannedAt: iso(before.bannedAt) },
            reason: input.reason ?? null,
          });
        }
      }
    });

    return this.adminDetail(playerId);
  }

  async leaderboard(query: LeaderboardQueryInput): Promise<PlayerSummary[]> {
    const orderBy: Prisma.PlayerOrderByWithRelationInput =
      query.sortBy === "money"
        ? { money: "desc" }
        : query.sortBy === "xp"
          ? { xp: "desc" }
          : { level: "desc" };
    const rows = await this.prisma.player.findMany({
      where: { bannedAt: null },
      orderBy: [orderBy, { createdAt: "asc" }],
      take: query.limit,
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
    });
    return rows.map(playerSummary);
  }

  // Used by the dashboard: one small query for health and counts.
  async count(): Promise<number> {
    return this.prisma.player.count();
  }
}

