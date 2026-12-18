import { Injectable } from "@nestjs/common";
import type { Item } from "@prisma/client";
import {
  EXPLORATION_COOLDOWN_S,
  EXPLORATION_XP,
  type ExplorationResult,
} from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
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

  // One exploration in one transaction. Lock, banned check, cooldown, scrap
  // roll, inventory, XP and stats commit together or not at all.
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
          id: { in: Object.keys(explorationWeights) },
          isActive: true,
        },
      });
      const activeMap = new Map<string, Item>(activeItems.map((item) => [item.id, item]));
      const entries = Object.entries(explorationWeights).filter(([id]) => activeMap.has(id));
      if (entries.length === 0) {
        throw new AppError("ACTION_NOT_ALLOWED", "No active scrap item is available to find.");
      }

      const cooldownExpiresAt = await this.cooldowns.consume(
        tx,
        playerId,
        "EXPLORATION",
        now,
        EXPLORATION_COOLDOWN_S,
      );

      const chosenId = pickWeighted(entries, rng);
      const item = activeMap.get(chosenId);
      if (!item) {
        throw new AppError("ACTION_NOT_ALLOWED", "No active scrap item is available to find.");
      }

      const quantity = 1;
      await this.inventory.addItemTx(tx, playerId, item, quantity, settings.inventoryCapacity);

      const xpGained = EXPLORATION_XP;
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

      return {
        item: itemView(item),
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
}
