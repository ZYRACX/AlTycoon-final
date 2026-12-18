import { Injectable } from "@nestjs/common";
import type { Item } from "@prisma/client";
import {
  type ItemRarity,
  type ItemView,
  type MiningConfigUpdateInput,
  type MiningConfigView,
  type MiningResult,
  type MiningStatistics,
} from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import type { AdminActor } from "../game.types";
import { GameConfigService } from "../config/game-config.service";
import { CooldownsService } from "../cooldowns/cooldowns.service";
import { InventoryService } from "../inventory/inventory.service";
import { LevelingService } from "../leveling/leveling.service";
import { itemView, miningOperationView } from "../mappers";

export function pickWeighted(
  entries: [string, number][],
  rng: () => number,
): string {
  const usable = entries.filter(([, weight]) => weight > 0);
  if (usable.length === 0) throw new AppError("ACTION_NOT_ALLOWED", "No resource weight is set.");
  const total = usable.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rng() * total;
  for (const [key, weight] of usable) {
    roll -= weight;
    if (roll < 0) return key;
  }
  const last = usable[usable.length - 1];
  if (!last) throw new AppError("ACTION_NOT_ALLOWED", "No resource weight is set.");
  return last[0];
}

// Fractional multipliers give a chance of one extra ore. 1.0x = 1, 3.0x = 3.
export function rollYield(multiplier: number, rng: () => number): number {
  const safe = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
  const base = Math.floor(safe);
  const fraction = safe - base;
  return Math.max(1, base + (rng() < fraction ? 1 : 0));
}

@Injectable()
export class MiningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: GameConfigService,
    private readonly cooldowns: CooldownsService,
    private readonly inventory: InventoryService,
    private readonly leveling: LevelingService,
  ) {}

  // One mining operation in one transaction. Lock, cooldown, reward, inventory,
  // XP and stats commit together or not at all.
  async mine(
    playerId: string,
    now: Date = new Date(),
    rng: () => number = Math.random,
  ): Promise<MiningResult> {
    const { settings, weights } = await this.config.load();
    const usableWeights = weights;

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({
        where: { id: playerId },
        include: { currentEquipment: true, stats: true },
      });
      if (!player) throw new AppError("NOT_FOUND", "Create your account first with /start.");
      if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");

      const activeItems = await tx.item.findMany({
        where: {
          id: {
            in: Object.entries(usableWeights)
              .filter(([, weight]) => weight > 0)
              .map(([id]) => id),
          },
          isActive: true,
          obtainedFrom: { has: "MINING" },
        },
      });
      const activeMap = new Map<string, Item>(activeItems.map((item) => [item.id, item]));
      const entries = Object.entries(usableWeights).filter(
        ([id, weight]) => weight > 0 && activeMap.has(id),
      );
      if (entries.length === 0) {
        throw new AppError("ACTION_NOT_ALLOWED", "No active item is configured for mining.");
      }
      const cooldownExpiresAt = await this.cooldowns.consume(
        tx,
        playerId,
        "MINING",
        now,
        settings.miningCooldownSeconds,
      );

      const multiplier = player.currentEquipment?.miningMultiplier ?? 1;
      const mined = new Map<string, { item: Item; quantity: number }>();
      let quantity = 0;
      for (let roll = 0; roll < 10; roll += 1) {
        const chosenId = pickWeighted(entries, rng);
        const item = activeMap.get(chosenId);
        if (!item) throw new AppError("ACTION_NOT_ALLOWED", "No active item is configured for mining.");
        const yielded = rollYield(multiplier, rng);
        quantity += yielded;
        const current = mined.get(item.id);
        mined.set(item.id, { item, quantity: (current?.quantity ?? 0) + yielded });
      }
      for (const { item, quantity: itemQuantity } of mined.values()) {
        await this.inventory.addItemTx(tx, playerId, item, itemQuantity, settings.inventoryCapacity);
      }

      const xpGained = settings.miningXp * 10;
      const progressed = this.leveling.applyXp(
        player.level,
        player.xp,
        xpGained,
        settings.xpPerLevelBase,
      );

      await tx.player.update({
        where: { id: playerId },
        data: {
          xp: progressed.xp,
          level: progressed.level,
          lastActiveAt: now,
        },
      });

      const stats = await tx.playerStats.upsert({
        where: { playerId },
        create: {
          playerId,
          totalMined: 1,
          totalItemsCollected: quantity,
        },
        update: {
          totalMined: { increment: 1 },
          totalItemsCollected: { increment: quantity },
        },
      });

      for (const { item, quantity: itemQuantity } of mined.values()) {
        await tx.miningOperation.create({
          data: { playerId, itemId: item.id, quantity: itemQuantity, xp: settings.miningXp * 10, createdAt: now },
        });
      }

      await tx.playerActivityLog.create({
        data: {
          playerId,
          action: "MINING",
          xp: xpGained,
          createdAt: now,
          items: [...mined.values()].map(({ item, quantity: itemQuantity }) => ({
            itemId: item.id,
            itemName: item.name,
            emojiName: item.emojiName,
            quantity: itemQuantity,
          })),
        },
      });

      return {
        items: [...mined.values()].map(({ item, quantity: itemQuantity }) => ({ item: itemView(item), quantity: itemQuantity })),
        quantity,
        xpGained,
        xp: progressed.xp,
        level: progressed.level,
        leveledUp: progressed.leveledUp,
        xpToNext: progressed.xpToNext,
        cooldownExpiresAt: cooldownExpiresAt.toISOString(),
        totalMined: stats.totalMined,
      };
    });
  }

  async getConfig(): Promise<MiningConfigView> {
    return this.config.getMiningConfig(await this.itemList());
  }

  // Every catalog item can be independently added to mining by its weight.
  async updateConfig(
    input: MiningConfigUpdateInput,
    actor: AdminActor,
  ): Promise<MiningConfigView> {
    const items = await this.itemList();
    let nextInput = input;
    if (input.weights) {
      const allowed = new Set(items.map((item) => item.id));
      const weights: Record<string, number> = {};
      for (const [id, weight] of Object.entries(input.weights)) {
        if (allowed.has(id) && weight > 0) weights[id] = weight;
      }
      nextInput = { ...input, weights };
    }
    return this.config.updateMiningConfig(nextInput, actor, items);
  }

  async statistics(): Promise<MiningStatistics> {
    const [totalOperations, statsSum, groups, recent, allItems] = await Promise.all([
      this.prisma.miningOperation.count(),
      this.prisma.playerStats.aggregate({ _sum: { totalItemsCollected: true } }),
      this.prisma.miningOperation.groupBy({
        by: ["itemId"],
        _sum: { quantity: true },
        _count: { _all: true },
      }),
      this.prisma.miningOperation.findMany({
        include: { item: true },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
      this.prisma.item.findMany({
        select: { id: true, name: true, rarity: true, emojiName: true },
      }),
    ]);

    const itemMap = new Map(allItems.map((item) => [item.id, item]));

    const resources = groups
      .map((group) => {
        const item = itemMap.get(group.itemId);
        return {
          itemId: group.itemId,
          name: item?.name ?? group.itemId,
          rarity: (item?.rarity ?? "COMMON") as ItemRarity,
          emojiName: item?.emojiName ?? group.itemId,
          quantity: group._sum.quantity ?? 0,
          operations: group._count._all,
        };
      })
      .sort((a, b) => b.quantity - a.quantity);

    return {
      totalOperations,
      totalItemsCollected: statsSum._sum.totalItemsCollected ?? 0,
      resources,
      recent: recent.map(miningOperationView),
    };
  }

  private async itemList(): Promise<MiningConfigView["items"]> {
    const items = await this.prisma.item.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        rarity: true,
        emojiName: true,
        isActive: true,
        obtainedFrom: true,
      },
    });
    return items.map((item) => ({
      id: item.id,
      name: item.name,
      rarity: item.rarity as ItemRarity,
      emojiName: item.emojiName,
      isActive: item.isActive,
      obtainedFrom: item.obtainedFrom,
    }));
  }
}

export type { ItemView };
