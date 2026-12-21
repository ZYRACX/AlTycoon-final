import { Injectable } from "@nestjs/common";
import type { Item } from "@prisma/client";
import {
  MINING_ROLLS,
  type ItemRarity,
  type ItemView,
  type MineDepositInput,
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
import { depositView, MineService } from "../mines/mine.service";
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

// A successful swing on an ore gives a whole number of units between the
// deposit's minimum and maximum yield.
export function rollDepositYield(
  yieldMin: number,
  yieldMax: number,
  rng: () => number,
): number {
  const low = Number.isFinite(yieldMin) ? Math.max(1, Math.floor(yieldMin)) : 1;
  const high = Number.isFinite(yieldMax) ? Math.max(low, Math.floor(yieldMax)) : low;
  if (high === low) return low;
  return low + Math.floor(rng() * (high - low + 1));
}

// Tool power comes from the equipped pickaxe. A swing breaks an ore only when
// the power is at least the ore hardness.
export function canBreakOre(toolPower: number, hardness: number): boolean {
  return toolPower + 1e-9 >= hardness;
}

@Injectable()
export class MiningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: GameConfigService,
    private readonly cooldowns: CooldownsService,
    private readonly inventory: InventoryService,
    private readonly leveling: LevelingService,
    private readonly mines: MineService,
  ) {}

  // One mining operation in one transaction. Lock, cooldown, reward, inventory,
  // XP and stats commit together or not at all. Without a mineId the default
  // (only active) mine is used. More mines will pass their own id here.
  async mine(
    playerId: string,
    now: Date = new Date(),
    rng: () => number = Math.random,
    mineId?: string,
  ): Promise<MiningResult> {
    const { settings } = await this.config.load();

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({
        where: { id: playerId },
        include: { currentEquipment: true, stats: true },
      });
      if (!player) throw new AppError("NOT_FOUND", "Create your account first with /start.");
      if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");

      const mine = await this.mines.resolveActiveMine(mineId, tx);
      const deposits = mine.deposits.filter(
        (deposit) =>
          deposit.weight > 0 &&
          deposit.item.isActive &&
          deposit.item.obtainedFrom.includes("MINING"),
      );
      if (deposits.length === 0) {
        throw new AppError("ACTION_NOT_ALLOWED", "No active item is configured for mining.");
      }
      const activeMap = new Map<string, Item>(deposits.map((deposit) => [deposit.itemId, deposit.item]));
      const entries: [string, number][] = deposits.map((deposit) => [deposit.itemId, deposit.weight]);

      const cooldownExpiresAt = await this.cooldowns.consume(
        tx,
        playerId,
        "MINING",
        now,
        mine.cooldownSeconds,
      );

      const toolPower = player.currentEquipment?.miningMultiplier ?? 1;
      const mined = new Map<string, { item: Item; quantity: number }>();
      let quantity = 0;
      let failedSwings = 0;
      for (let roll = 0; roll < MINING_ROLLS; roll += 1) {
        const chosenId = pickWeighted(entries, rng);
        const deposit = deposits.find((candidate) => candidate.itemId === chosenId);
        const item = activeMap.get(chosenId);
        if (!deposit || !item) {
          throw new AppError("ACTION_NOT_ALLOWED", "No active item is configured for mining.");
        }
        // An ore that is harder than the pickaxe power breaks the swing.
        if (!canBreakOre(toolPower, deposit.hardness)) {
          failedSwings += 1;
          continue;
        }
        const yielded = rollDepositYield(deposit.yieldMin, deposit.yieldMax, rng);
        quantity += yielded;
        const current = mined.get(item.id);
        mined.set(item.id, { item, quantity: (current?.quantity ?? 0) + yielded });
      }
      for (const { item, quantity: itemQuantity } of mined.values()) {
        await this.inventory.addItemTx(tx, playerId, item, itemQuantity, settings.inventoryCapacity);
      }

      const xpGained = mine.xpPerRoll * MINING_ROLLS;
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
          data: {
            playerId,
            mineId: mine.id,
            itemId: item.id,
            quantity: itemQuantity,
            xp: xpGained,
            createdAt: now,
          },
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
        mineId: mine.id,
        mineName: mine.name,
        items: [...mined.values()].map(({ item, quantity: itemQuantity }) => ({ item: itemView(item), quantity: itemQuantity })),
        quantity,
        failedSwings,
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

  async getConfig(mineId?: string): Promise<MiningConfigView> {
    const [mine, items] = await Promise.all([
      this.mines.resolveConfigMine(mineId),
      this.itemList(),
    ]);
    const deposits = mine.deposits.map(depositView);
    const weights: Record<string, number> = {};
    for (const deposit of deposits) {
      if (deposit.weight > 0) weights[deposit.itemId] = deposit.weight;
    }
    return {
      mineId: mine.id,
      mineName: mine.name,
      depth: mine.depth,
      cooldownSeconds: mine.cooldownSeconds,
      miningXp: mine.xpPerRoll,
      weights,
      deposits,
      items,
    };
  }

  // The mining configuration page edits one mine: its cooldown, XP per roll
  // and ore list. `weights` is kept for the existing form; `deposits` carries
  // the full deposit data (hardness and yield range).
  async updateConfig(
    input: MiningConfigUpdateInput,
    actor: AdminActor,
  ): Promise<MiningConfigView> {
    const mine = await this.mines.resolveConfigMine(input.mineId);
    const items = await this.itemList();
    const allowed = new Set(items.map((item) => item.id));

    let deposits: MineDepositInput[] | undefined;
    if (input.deposits !== undefined) {
      deposits = input.deposits
        .filter((deposit) => allowed.has(deposit.itemId) && deposit.weight > 0)
        .map((deposit) => ({ ...deposit }));
    } else if (input.weights !== undefined) {
      deposits = this.mergeWeightsIntoDeposits(
        mine.deposits.map(depositView),
        input.weights,
        allowed,
      );
    }

    await this.mines.updateMine(
      mine.id,
      {
        cooldownSeconds: input.cooldownSeconds,
        xpPerRoll: input.miningXp,
        ...(deposits !== undefined ? { deposits } : {}),
        ...(input.reason !== undefined ? { reason: input.reason } : {}),
      },
      actor,
    );
    return this.getConfig(mine.id);
  }

  private mergeWeightsIntoDeposits(
    existing: MiningConfigView["deposits"],
    weights: Record<string, number>,
    allowed: Set<string>,
  ): MineDepositInput[] {
    const byItem = new Map(existing.map((deposit) => [deposit.itemId, deposit]));
    const next: MineDepositInput[] = [];
    for (const [itemId, weight] of Object.entries(weights)) {
      if (!allowed.has(itemId) || !(weight > 0)) continue;
      const current = byItem.get(itemId);
      next.push({
        itemId,
        weight,
        hardness: current?.hardness ?? 1,
        yieldMin: current?.yieldMin ?? 1,
        yieldMax: current?.yieldMax ?? 1,
      });
    }
    // The weights map is the full list from the form, so omitted items leave
    // the mine. Existing deposits keep their hardness and yield range.
    return next;
  }

  async statistics(mineId?: string): Promise<MiningStatistics> {
    const where = mineId ? { mineId } : {};
    const [totalOperations, statsSum, groups, recent, allItems] = await Promise.all([
      this.prisma.miningOperation.count({ where }),
      this.prisma.playerStats.aggregate({ _sum: { totalItemsCollected: true } }),
      this.prisma.miningOperation.groupBy({
        by: ["itemId"],
        where,
        _sum: { quantity: true },
        _count: { _all: true },
      }),
      this.prisma.miningOperation.findMany({
        where,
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
