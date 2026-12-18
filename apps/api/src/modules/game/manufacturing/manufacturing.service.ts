import { Injectable, Optional } from "@nestjs/common";
import type { Item, ManufacturingJob } from "@prisma/client";
import {
  MANUFACTURING_QUANTITY_MAX,
  type ManufacturingCollectResult,
  type ManufacturingConfigUpdateInput,
  type ManufacturingConfigView,
  type ManufacturingJobView,
  type ManufacturingRecipeInput,
  type ManufacturingRecipeView,
  type ManufacturingStatusView,
} from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import type { AdminActor } from "../game.types";
import { AuditService } from "../audit.service";
import { GameConfigService } from "../config/game-config.service";
import { InventoryService } from "../inventory/inventory.service";
import { itemView } from "../mappers";

function jobView(
  job: ManufacturingJob,
  names: Record<string, string>,
  now: Date,
): ManufacturingJobView {
  const remainingMs = job.readyAt.getTime() - now.getTime();
  return {
    recipeId: job.recipeId,
    batches: job.batches,
    startedAt: job.startedAt.toISOString(),
    readyAt: job.readyAt.toISOString(),
    ready: remainingMs <= 0,
    remainingSeconds: Math.max(0, Math.ceil(remainingMs / 1000)),
    inputItemId: job.inputItemId,
    inputItemName: names[job.inputItemId] ?? job.inputItemId,
    inputQuantity: job.inputQuantity,
    outputItemId: job.outputItemId,
    outputItemName: names[job.outputItemId] ?? job.outputItemId,
    outputQuantity: job.outputQuantity,
    byproductItemId: job.byproductItemId,
    byproductItemName: job.byproductItemId
      ? (names[job.byproductItemId] ?? job.byproductItemId)
      : null,
    byproductChancePercent: job.byproductChancePercent,
    byproductQuantity: job.byproductQuantity,
  };
}

@Injectable()
export class ManufacturingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: GameConfigService,
    private readonly inventory: InventoryService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  private async namesFor(ids: string[]): Promise<Record<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return {};
    const rows = await this.prisma.item.findMany({
      where: { id: { in: unique } },
      select: { id: true, name: true },
    });
    return Object.fromEntries(rows.map((row) => [row.id, row.name]));
  }

  private recipeView(
    recipe: ManufacturingRecipeInput,
    names: Record<string, string>,
  ): ManufacturingRecipeView {
    return {
      ...recipe,
      inputItemName: names[recipe.inputItemId] ?? recipe.inputItemId,
      outputItemName: names[recipe.outputItemId] ?? recipe.outputItemId,
      byproductItemName: recipe.byproductItemId
        ? (names[recipe.byproductItemId] ?? recipe.byproductItemId)
        : null,
    };
  }

  private async recipesView(
    recipes: ManufacturingRecipeInput[],
  ): Promise<ManufacturingRecipeView[]> {
    const ids = recipes.flatMap((recipe) => [
      recipe.inputItemId,
      recipe.outputItemId,
      ...(recipe.byproductItemId ? [recipe.byproductItemId] : []),
    ]);
    const names = await this.namesFor(ids);
    return recipes.map((recipe) => this.recipeView(recipe, names));
  }

  async status(playerId: string, now: Date = new Date()): Promise<ManufacturingStatusView> {
    const [recipes, job] = await Promise.all([
      this.config.getManufacturingRecipes(),
      this.prisma.manufacturingJob.findUnique({ where: { playerId } }),
    ]);
    const jobNames = job
      ? await this.namesFor([
          job.inputItemId,
          job.outputItemId,
          ...(job.byproductItemId ? [job.byproductItemId] : []),
        ])
      : {};
    return {
      config: { recipes: await this.recipesView(recipes) },
      job: job ? jobView(job, jobNames, now) : null,
    };
  }

  async configured(): Promise<ManufacturingConfigView> {
    return { recipes: await this.recipesView(await this.config.getManufacturingRecipes()) };
  }

  async updateConfigured(
    input: ManufacturingConfigUpdateInput,
    actor: AdminActor,
  ): Promise<ManufacturingConfigView> {
    const itemIds = [
      ...new Set(
        input.recipes.flatMap((recipe) => [
          recipe.inputItemId,
          recipe.outputItemId,
          ...(recipe.byproductItemId ? [recipe.byproductItemId] : []),
        ]),
      ),
    ];
    const items = await this.prisma.item.findMany({
      where: { id: { in: itemIds } },
      select: { id: true, isActive: true },
    });
    const itemsById = new Map(items.map((item) => [item.id, item]));
    for (const recipe of input.recipes) {
      for (const [role, itemId] of [
        ["input", recipe.inputItemId],
        ["output", recipe.outputItemId],
        ...(recipe.byproductItemId ? [["byproduct", recipe.byproductItemId]] : []),
      ] as const) {
        const item = itemsById.get(itemId);
        if (!item) {
          throw new AppError(
            "VALIDATION_FAILED",
            `Recipe "${recipe.id}" refers to an unknown ${role} item "${itemId}".`,
          );
        }
        if (recipe.isActive && role !== "byproduct" && !item.isActive) {
          throw new AppError(
            "VALIDATION_FAILED",
            `Recipe "${recipe.id}" uses a disabled ${role} item "${itemId}".`,
          );
        }
      }
    }

    const recipes = await this.config.updateManufacturingRecipes(
      input.recipes,
      actor,
      input.reason,
    );
    return { recipes: await this.recipesView(recipes) };
  }

  // One job per player. Starting consumes the input item for all batches and
  // stores a copy of the recipe so later admin changes do not change the job.
  async start(
    playerId: string,
    recipeId: string,
    quantity = 1,
    now: Date = new Date(),
  ): Promise<ManufacturingStatusView> {
    const recipes = await this.config.getManufacturingRecipes();
    const id = recipeId.trim().toLowerCase();
    const recipe = recipes.find((candidate) => candidate.id === id && candidate.isActive);
    if (!recipe) {
      throw new AppError("NOT_FOUND", "That recipe does not exist or is disabled.");
    }
    const batches = Number.isInteger(quantity) ? quantity : 0;
    if (batches < 1 || batches > MANUFACTURING_QUANTITY_MAX) {
      throw new AppError(
        "VALIDATION_FAILED",
        `Quantity must be a whole number from 1 to ${MANUFACTURING_QUANTITY_MAX}.`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({
        where: { id: playerId },
        select: { id: true, bannedAt: true },
      });
      if (!player) throw new AppError("NOT_FOUND", "Create your account first with /start.");
      if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");

      const existing = await tx.manufacturingJob.findUnique({ where: { playerId } });
      if (existing) {
        throw new AppError(
          "ACTION_NOT_ALLOWED",
          "You already have a manufacturing job. Use /manufacture to collect it when it is ready.",
        );
      }

      const [input, output] = await Promise.all([
        tx.item.findUnique({ where: { id: recipe.inputItemId } }),
        tx.item.findUnique({ where: { id: recipe.outputItemId } }),
      ]);
      if (!input || !input.isActive || !output || !output.isActive) {
        throw new AppError("ACTION_NOT_ALLOWED", "That recipe is not available right now.");
      }

      const totalInput = recipe.inputQuantity * batches;
      const totalOutput = recipe.outputQuantity * batches;
      const totalSeconds = recipe.durationSeconds * batches;

      // The whole output must fit one stack. Check before consuming inputs.
      const outputLimit = output.stackable ? output.maxStack : 1;
      if (totalOutput > outputLimit) {
        throw new AppError(
          "VALIDATION_FAILED",
          `That quantity gives ${totalOutput} ${output.name}, above the stack limit of ${outputLimit}.`,
        );
      }

      await this.inventory.removeItemTx(tx, playerId, input.id, totalInput);
      const readyAt = new Date(now.getTime() + totalSeconds * 1000);
      const job = await tx.manufacturingJob.create({
        data: {
          playerId,
          recipeId: recipe.id,
          batches,
          inputItemId: input.id,
          inputQuantity: totalInput,
          outputItemId: output.id,
          outputQuantity: totalOutput,
          byproductItemId: recipe.byproductItemId || null,
          byproductChancePercent: recipe.byproductChancePercent,
          byproductQuantity: recipe.byproductQuantity,
          startedAt: now,
          readyAt,
        },
      });
      await tx.player.update({ where: { id: playerId }, data: { lastActiveAt: now } });

      const names: Record<string, string> = { [input.id]: input.name, [output.id]: output.name };
      if (recipe.byproductItemId) {
        const byproduct = await tx.item.findUnique({
          where: { id: recipe.byproductItemId },
          select: { id: true, name: true },
        });
        if (byproduct) names[byproduct.id] = byproduct.name;
      }
      return {
        config: { recipes: await this.recipesView(recipes) },
        job: jobView(job, names, now),
      };
    });
  }

  // Collecting is atomic. A ready job gives the total output and rolls the
  // byproduct once per batch. If an item does not fit, nothing changes.
  async collect(
    playerId: string,
    now: Date = new Date(),
    rng: () => number = Math.random,
  ): Promise<ManufacturingCollectResult> {
    const { settings } = await this.config.load();

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({
        where: { id: playerId },
        select: { id: true, bannedAt: true },
      });
      if (!player) throw new AppError("NOT_FOUND", "Create your account first with /start.");
      if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");

      const job = await tx.manufacturingJob.findUnique({ where: { playerId } });
      if (!job) throw new AppError("NOT_FOUND", "You have no manufacturing job.");

      const remainingMs = job.readyAt.getTime() - now.getTime();
      if (remainingMs > 0) {
        const remainingSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
        throw new AppError(
          "ACTION_NOT_ALLOWED",
          `The job is not ready yet. Wait ${remainingSeconds} seconds.`,
          { remainingSeconds },
        );
      }

      // The job stored its output snapshot. An item disabled after the job
      // started can still be collected, so an admin disable never strands it.
      const output = await tx.item.findUnique({ where: { id: job.outputItemId } });
      if (!output) {
        throw new AppError("ACTION_NOT_ALLOWED", "The product item is not available.");
      }
      await this.inventory.addItemTx(tx, playerId, output, job.outputQuantity, settings.inventoryCapacity);

      let byproduct: { item: Item; quantity: number } | null = null;
      if (job.byproductItemId && job.byproductQuantity > 0 && job.byproductChancePercent > 0) {
        const byproductItem = await tx.item.findUnique({ where: { id: job.byproductItemId } });
        if (byproductItem && byproductItem.isActive) {
          let hits = 0;
          for (let index = 0; index < Math.max(1, job.batches); index += 1) {
            if (rng() * 100 < job.byproductChancePercent) hits += 1;
          }
          if (hits > 0) {
            const quantity = hits * job.byproductQuantity;
            // A byproduct that cannot fit is skipped. The main output and job
            // still collect, so a later capacity or stack change cannot strand it.
            try {
              await this.inventory.addItemTx(
                tx,
                playerId,
                byproductItem,
                quantity,
                settings.inventoryCapacity,
              );
              byproduct = { item: byproductItem, quantity };
            } catch (error) {
              if (!(error instanceof AppError) || error.code !== "INVENTORY_FULL") throw error;
            }
          }
        }
      }

      await tx.manufacturingJob.delete({ where: { id: job.id } });
      await tx.player.update({ where: { id: playerId }, data: { lastActiveAt: now } });

      return {
        output: { item: itemView(output), quantity: job.outputQuantity },
        byproduct: byproduct
          ? { item: itemView(byproduct.item), quantity: byproduct.quantity }
          : null,
        collectedAt: now.toISOString(),
      };
    });
  }

  // Administrative recovery for a job that cannot be collected after a
  // configuration change. The job is removed; the admin can grant a refund.
  async cancelByAdmin(
    playerId: string,
    actor: AdminActor,
    now: Date = new Date(),
  ): Promise<{ playerId: string; cancelled: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "player" WHERE id = ${playerId}::uuid FOR UPDATE`;
      const player = await tx.player.findUnique({
        where: { id: playerId },
        select: { id: true },
      });
      if (!player) throw new AppError("NOT_FOUND", "There is no player with this id.");
      const job = await tx.manufacturingJob.findUnique({ where: { playerId } });
      if (!job) throw new AppError("NOT_FOUND", "That player has no manufacturing job.");

      await tx.manufacturingJob.delete({ where: { id: job.id } });
      if (this.audit) {
        await this.audit.record(tx, actor, {
          action: "MANUFACTURING_JOB_CANCEL",
          targetType: "player",
          targetId: playerId,
          metadata: {
            recipeId: job.recipeId,
            batches: job.batches,
            inputItemId: job.inputItemId,
            inputQuantity: job.inputQuantity,
            outputItemId: job.outputItemId,
            outputQuantity: job.outputQuantity,
          },
          reason: null,
        });
      }
      await tx.player.update({ where: { id: playerId }, data: { lastActiveAt: now } });
      return { playerId, cancelled: true };
    });
  }
}
