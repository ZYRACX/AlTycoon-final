import { Injectable } from "@nestjs/common";
import type { Item } from "@prisma/client";
import {
  EXPLORATION_COOLDOWN_S,
  EXPLORATION_ROLLS,
  EXPLORATION_XP,
  type ExplorationConfigUpdateInput,
  type ExplorationConfigView,
  type ExplorationResult,
  type ItemRarity,
} from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import type { AdminActor } from "../game.types";
import { GameConfigService } from "../config/game-config.service";
import { CooldownsService } from "../cooldowns/cooldowns.service";
import { InventoryService } from "../inventory/inventory.service";
import { LevelingService } from "../leveling/leveling.service";
import { itemView } from "../mappers";
import { pickWeighted } from "../mining/mining.service";

@Injectable()
export class ExplorationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: GameConfigService,
    private readonly cooldowns: CooldownsService,
    private readonly inventory: InventoryService,
    private readonly leveling: LevelingService,
  ) {}

  // One exploration in one transaction. Lock, banned check, cooldown, 10 scrap
  // rolls, inventory, XP and stats commit together or not at all.
  async explore(
    playerId: string,
    now: Date = new Date(),
    rng: () => number = Math.random,
  ): Promise<ExplorationResult> {
    const { settings, explorationWeights } = await this.config.load();

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({ where: { id: playerId } });
      if (!player) throw new AppError("NOT_FOUND", "Create your account first with /start.");
      if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");

      const activeItems = await tx.item.findMany({
        where: {
          id: {
            in: Object.entries(explorationWeights)
              .filter(([, weight]) => weight > 0)
              .map(([id]) => id),
          },
          isActive: true,
          obtainedFrom: { has: "EXPLORATION" },
        },
      });
      const activeMap = new Map<string, Item>(activeItems.map((item) => [item.id, item]));
      const entries = Object.entries(explorationWeights).filter(
        ([id, weight]) => weight > 0 && activeMap.has(id),
      );
      if (entries.length === 0) {
        throw new AppError("ACTION_NOT_ALLOWED", "No active item is configured for exploration.");
      }

      const cooldownExpiresAt = await this.cooldowns.consume(
        tx,
        playerId,
        "EXPLORATION",
        now,
        EXPLORATION_COOLDOWN_S,
      );

      const found = new Map<string, { item: Item; quantity: number }>();
      let quantity = 0;
      for (let roll = 0; roll < EXPLORATION_ROLLS; roll += 1) {
        const chosenId = pickWeighted(entries, rng);
        const item = activeMap.get(chosenId);
        if (!item) {
          throw new AppError("ACTION_NOT_ALLOWED", "No active item is configured for exploration.");
        }
        quantity += 1;
        const current = found.get(item.id);
        found.set(item.id, { item, quantity: (current?.quantity ?? 0) + 1 });
      }

      for (const { item, quantity: itemQuantity } of found.values()) {
        await this.inventory.addItemTx(tx, playerId, item, itemQuantity, settings.inventoryCapacity);
      }

      const xpGained = EXPLORATION_XP * EXPLORATION_ROLLS;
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

      await tx.playerStats.upsert({
        where: { playerId },
        create: { playerId, totalItemsCollected: quantity },
        update: { totalItemsCollected: { increment: quantity } },
      });

      await tx.playerActivityLog.create({
        data: {
          playerId,
          action: "EXPLORATION",
          xp: xpGained,
          createdAt: now,
          items: [...found.values()].map(({ item, quantity: itemQuantity }) => ({
            itemId: item.id,
            itemName: item.name,
            emojiName: item.emojiName,
            quantity: itemQuantity,
          })),
        },
      });

      return {
        items: [...found.values()].map(({ item, quantity: itemQuantity }) => ({ item: itemView(item), quantity: itemQuantity })),
        quantity,
        xpGained,
        xp: progressed.xp,
        level: progressed.level,
        leveledUp: progressed.leveledUp,
        xpToNext: progressed.xpToNext,
        cooldownExpiresAt: cooldownExpiresAt.toISOString(),
      };
    });
  }

  async getConfig(): Promise<ExplorationConfigView> {
    const items = await this.itemList();
    const { explorationWeights } = await this.config.load();
    return {
      cooldownSeconds: EXPLORATION_COOLDOWN_S,
      explorationXp: EXPLORATION_XP,
      weights: explorationWeights,
      items,
    };
  }

  // Every catalog item can be independently added to exploration by its weight.
  async updateConfig(
    input: ExplorationConfigUpdateInput,
    actor: AdminActor,
  ): Promise<ExplorationConfigView> {
    if (input.weights) {
      const items = await this.itemList();
      const allowed = new Set(items.map((item) => item.id));
      const weights: Record<string, number> = {};
      for (const [id, weight] of Object.entries(input.weights)) {
        if (allowed.has(id) && weight > 0) weights[id] = weight;
      }
      await this.config.updateExplorationConfig({ ...input, weights }, actor);
    }
    return this.getConfig();
  }

  private async itemList(): Promise<ExplorationConfigView["items"]> {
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
