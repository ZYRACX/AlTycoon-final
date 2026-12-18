import { Injectable } from "@nestjs/common";
import type { GameConfig, Prisma } from "@prisma/client";
import {
  DEFAULT_EXPLORATION_WEIGHTS,
  DEFAULT_MINING_WEIGHTS,
  DEFAULT_SYSTEM_ITEM_WEIGHT,
  EXPLORATION_WEIGHTS_KEY,
  GAME_SETTING_DEFAULTS,
  GAME_SETTING_KEYS,
  ITEM_SOURCES,
  MANUFACTURING_CONFIG_KEY,
  MANUFACTURING_DEFAULT_RECIPES,
  MANUFACTURING_DURATION_S_MAX,
  MANUFACTURING_DURATION_S_MIN,
  MANUFACTURING_QUANTITY_MAX,
  MANUFACTURING_RECIPES_MAX,
  MAX_MINING_WEIGHTS,
  MINING_WEIGHTS_KEY,
  type EconomyConfigUpdateInput,
  type ExplorationConfigUpdateInput,
  type GameSettingsView,
  type ItemSource,
  type ManufacturingRecipeInput,
  type MiningConfigUpdateInput,
  type MiningConfigView,
  type SettingsUpdateInput,
} from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import { AuditService } from "../audit.service";
import type { AdminActor } from "../game.types";

const CACHE_TTL_MS = 30_000;

type ConfigSet = {
  settings: GameSettingsView;
  weights: Record<string, number>;
  explorationWeights: Record<string, number>;
  manufacturing: ManufacturingRecipeInput[];
};

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asWeights(
  value: unknown,
  fallback: Record<string, number> = DEFAULT_MINING_WEIGHTS,
): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...fallback };
  }
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) out[key] = raw;
  }
  // An explicitly saved empty/zero list means the system has no configured drops.
  // Defaults apply only when no valid config object exists yet.
  return out;
}

const SOURCE_WEIGHT_CONFIG: Record<
  ItemSource,
  { key: string; fallback: Record<string, number> }
> = {
  MINING: { key: MINING_WEIGHTS_KEY, fallback: DEFAULT_MINING_WEIGHTS },
  EXPLORATION: { key: EXPLORATION_WEIGHTS_KEY, fallback: DEFAULT_EXPLORATION_WEIGHTS },
};

const DEFAULT_RECIPES: ManufacturingRecipeInput[] = MANUFACTURING_DEFAULT_RECIPES.map(
  (recipe) => ({ ...recipe, byproductItemId: recipe.byproductItemId }),
);

function asItemId(value: unknown): string | null {
  return typeof value === "string" && /^[a-z0-9_]{2,64}$/.test(value) ? value : null;
}

function asRecipeList(value: unknown): ManufacturingRecipeInput[] {
  const source =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  if (!source || !Array.isArray(source.recipes)) return DEFAULT_RECIPES;
  const whole = (
    item: Record<string, unknown>,
    key: string,
    fallback: number,
    min: number,
    max: number,
  ): number => {
    const raw = item[key];
    return typeof raw === "number" && Number.isInteger(raw) && raw >= min && raw <= max
      ? raw
      : fallback;
  };
  const seen = new Set<string>();
  const recipes: ManufacturingRecipeInput[] = [];
  for (const raw of source.recipes.slice(0, MANUFACTURING_RECIPES_MAX)) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const item = raw as Record<string, unknown>;
    const id = asItemId(item.id);
    const inputItemId = asItemId(item.inputItemId);
    const outputItemId = asItemId(item.outputItemId);
    if (!id || !inputItemId || !outputItemId || seen.has(id)) continue;
    seen.add(id);
    recipes.push({
      id,
      inputItemId,
      outputItemId,
      inputQuantity: whole(item, "inputQuantity", 1, 1, MANUFACTURING_QUANTITY_MAX),
      outputQuantity: whole(item, "outputQuantity", 1, 1, MANUFACTURING_QUANTITY_MAX),
      durationSeconds: whole(
        item,
        "durationSeconds",
        60,
        MANUFACTURING_DURATION_S_MIN,
        MANUFACTURING_DURATION_S_MAX,
      ),
      byproductItemId: item.byproductItemId === null ? null : asItemId(item.byproductItemId),
      byproductChancePercent: whole(item, "byproductChancePercent", 0, 0, 100),
      byproductQuantity: whole(item, "byproductQuantity", 1, 1, MANUFACTURING_QUANTITY_MAX),
      isActive: typeof item.isActive === "boolean" ? item.isActive : true,
    });
  }
  return recipes;
}

@Injectable()
export class GameConfigService {
  private cache: { at: number; value: ConfigSet } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  invalidate(): void {
    this.cache = null;
  }

  // Reads all editable settings and the mining weights. Falls back to the
  // shared defaults for any key that has no row yet.
  async load(force = false): Promise<ConfigSet> {
    if (!force && this.cache && Date.now() - this.cache.at < CACHE_TTL_MS) {
      return this.cache.value;
    }

    const rows = await this.prisma.gameConfig.findMany({
      where: {
        key: {
          in: [
            ...Object.values(GAME_SETTING_KEYS),
            MINING_WEIGHTS_KEY,
            EXPLORATION_WEIGHTS_KEY,
            MANUFACTURING_CONFIG_KEY,
          ],
        },
      },
    });
    const byKey = new Map<string, unknown>(rows.map((row: GameConfig) => [row.key, row.value]));

    const settings: GameSettingsView = {
      startingMoney: asNumber(
        byKey.get(GAME_SETTING_KEYS.startingMoney),
        GAME_SETTING_DEFAULTS.startingMoney,
      ),
      miningCooldownSeconds: asNumber(
        byKey.get(GAME_SETTING_KEYS.miningCooldownSeconds),
        GAME_SETTING_DEFAULTS.miningCooldownSeconds,
      ),
      miningXp: asNumber(byKey.get(GAME_SETTING_KEYS.miningXp), GAME_SETTING_DEFAULTS.miningXp),
      xpPerLevelBase: asNumber(
        byKey.get(GAME_SETTING_KEYS.xpPerLevelBase),
        GAME_SETTING_DEFAULTS.xpPerLevelBase,
      ),
      inventoryCapacity: asNumber(
        byKey.get(GAME_SETTING_KEYS.inventoryCapacity),
        GAME_SETTING_DEFAULTS.inventoryCapacity,
      ),
      sellMultiplier: asNumber(
        byKey.get(GAME_SETTING_KEYS.sellMultiplier),
        GAME_SETTING_DEFAULTS.sellMultiplier,
      ),
      shopEnabled: asBoolean(
        byKey.get(GAME_SETTING_KEYS.shopEnabled),
        GAME_SETTING_DEFAULTS.shopEnabled,
      ),
    };
    const weights = asWeights(byKey.get(MINING_WEIGHTS_KEY));
    const explorationWeights = asWeights(
      byKey.get(EXPLORATION_WEIGHTS_KEY),
      DEFAULT_EXPLORATION_WEIGHTS,
    );
    const manufacturing = asRecipeList(byKey.get(MANUFACTURING_CONFIG_KEY));

    const value: ConfigSet = { settings, weights, explorationWeights, manufacturing };
    this.cache = { at: Date.now(), value };
    return value;
  }

  async getSettings(): Promise<GameSettingsView> {
    return (await this.load()).settings;
  }

  async getWeights(): Promise<Record<string, number>> {
    return (await this.load()).weights;
  }

  async getExplorationWeights(): Promise<Record<string, number>> {
    return (await this.load()).explorationWeights;
  }

  private async write(
    entries: { key: string; value: unknown }[],
    actor: AdminActor,
    reason: string | undefined,
    metadata?: Record<string, unknown>,
    afterWrite?: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        await tx.gameConfig.upsert({
          where: { key: entry.key },
          create: { key: entry.key, value: JSON.parse(JSON.stringify(entry.value)) },
          update: { value: JSON.parse(JSON.stringify(entry.value)) },
        });
      }
      if (afterWrite) await afterWrite(tx);
      await this.audit.record(tx, actor, {
        action: "CONFIG_UPDATE",
        targetType: "game_config",
        targetId: entries.map((entry) => entry.key).join(","),
        metadata: metadata ?? Object.fromEntries(entries.map((entry) => [entry.key, entry.value])),
        reason: reason ?? null,
      });
    });
    this.invalidate();
  }

  async updateSettings(input: SettingsUpdateInput, actor: AdminActor): Promise<GameSettingsView> {
    if (input.inventoryCapacity !== undefined) {
      const activeJob = await this.prisma.manufacturingJob.findFirst({
        where: { outputQuantity: { gt: input.inventoryCapacity } },
        orderBy: { outputQuantity: "desc" },
        select: { outputQuantity: true },
      });
      if (activeJob) {
        throw new AppError(
          "VALIDATION_FAILED",
          `Inventory capacity cannot go below a running manufacturing output of ${activeJob.outputQuantity}.`,
        );
      }
    }
    const entries: { key: string; value: unknown }[] = [];
    if (input.startingMoney !== undefined) {
      entries.push({ key: GAME_SETTING_KEYS.startingMoney, value: input.startingMoney });
    }
    if (input.miningCooldownSeconds !== undefined) {
      entries.push({
        key: GAME_SETTING_KEYS.miningCooldownSeconds,
        value: input.miningCooldownSeconds,
      });
    }
    if (input.miningXp !== undefined) {
      entries.push({ key: GAME_SETTING_KEYS.miningXp, value: input.miningXp });
    }
    if (input.xpPerLevelBase !== undefined) {
      entries.push({ key: GAME_SETTING_KEYS.xpPerLevelBase, value: input.xpPerLevelBase });
    }
    if (input.inventoryCapacity !== undefined) {
      entries.push({ key: GAME_SETTING_KEYS.inventoryCapacity, value: input.inventoryCapacity });
    }
    if (input.sellMultiplier !== undefined) {
      entries.push({ key: GAME_SETTING_KEYS.sellMultiplier, value: input.sellMultiplier });
    }
    if (input.shopEnabled !== undefined) {
      entries.push({ key: GAME_SETTING_KEYS.shopEnabled, value: input.shopEnabled });
    }
    if (entries.length === 0) return this.getSettings();
    await this.write(entries, actor, input.reason);
    return this.getSettings();
  }

  async updateMiningConfig(
    input: MiningConfigUpdateInput,
    actor: AdminActor,
    items: MiningConfigView["items"],
  ): Promise<MiningConfigView> {
    const entries: { key: string; value: unknown }[] = [];
    if (input.cooldownSeconds !== undefined) {
      entries.push({
        key: GAME_SETTING_KEYS.miningCooldownSeconds,
        value: input.cooldownSeconds,
      });
    }
    if (input.miningXp !== undefined) {
      entries.push({ key: GAME_SETTING_KEYS.miningXp, value: input.miningXp });
    }
    if (input.weights !== undefined) {
      entries.push({ key: MINING_WEIGHTS_KEY, value: input.weights });
    }
    if (entries.length > 0) {
      await this.write(entries, actor, input.reason, undefined, async (tx) => {
        if (input.weights !== undefined) {
          await this.applySystemWeightsToItemsTx(tx, "MINING", input.weights);
        }
      });
    }
    return this.getMiningConfig(items);
  }

  async updateEconomyConfig(
    input: EconomyConfigUpdateInput,
    actor: AdminActor,
  ): Promise<GameSettingsView> {
    const entries: { key: string; value: unknown }[] = [];
    if (input.startingMoney !== undefined) {
      entries.push({ key: GAME_SETTING_KEYS.startingMoney, value: input.startingMoney });
    }
    if (input.sellMultiplier !== undefined) {
      entries.push({ key: GAME_SETTING_KEYS.sellMultiplier, value: input.sellMultiplier });
    }
    if (input.shopEnabled !== undefined) {
      entries.push({ key: GAME_SETTING_KEYS.shopEnabled, value: input.shopEnabled });
    }
    if (entries.length > 0) await this.write(entries, actor, input.reason);
    return this.getSettings();
  }

  async getManufacturingRecipes(): Promise<ManufacturingRecipeInput[]> {
    return (await this.load()).manufacturing;
  }

  async updateExplorationConfig(
    input: ExplorationConfigUpdateInput,
    actor: AdminActor,
  ): Promise<Record<string, number>> {
    if (input.weights !== undefined) {
      await this.write(
        [{ key: EXPLORATION_WEIGHTS_KEY, value: input.weights }],
        actor,
        input.reason,
        undefined,
        (tx) => this.applySystemWeightsToItemsTx(tx, "EXPLORATION", input.weights!),
      );
    }
    return this.getExplorationWeights();
  }

  // Keeps Item.obtainedFrom in sync when a system saves its weight list.
  private async applySystemWeightsToItemsTx(
    tx: Prisma.TransactionClient,
    source: ItemSource,
    weights: Record<string, number>,
  ): Promise<void> {
    const items = await tx.item.findMany({ select: { id: true, obtainedFrom: true } });
    for (const item of items) {
      const shouldHave = (weights[item.id] ?? 0) > 0;
      const has = item.obtainedFrom.includes(source);
      if (shouldHave === has) continue;
      const next = shouldHave
        ? [...item.obtainedFrom, source]
        : item.obtainedFrom.filter((value) => value !== source);
      await tx.item.update({ where: { id: item.id }, data: { obtainedFrom: next } });
    }
  }

  // Keeps the system weight lists in sync when an item's obtainedFrom changes.
  // Adds a default weight for a new system and removes the weight for a removed one.
  async syncItemSourcesTx(
    tx: Prisma.TransactionClient,
    itemId: string,
    before: ItemSource[],
    after: ItemSource[],
  ): Promise<void> {
    for (const source of ITEM_SOURCES) {
      const had = before.includes(source);
      const has = after.includes(source);
      if (had === has) continue;
      const { key, fallback } = SOURCE_WEIGHT_CONFIG[source];
      const row = await tx.gameConfig.findUnique({ where: { key } });
      const next: Record<string, number> = { ...asWeights(row?.value, fallback) };
      if (has) {
        if (!((next[itemId] ?? 0) > 0)) {
          const active = Object.values(next).filter((weight) => weight > 0).length;
          if (active >= MAX_MINING_WEIGHTS) {
            throw new AppError(
              "VALIDATION_FAILED",
              `At most ${MAX_MINING_WEIGHTS} items can be in ${source.toLowerCase()}.`,
            );
          }
          next[itemId] = DEFAULT_SYSTEM_ITEM_WEIGHT;
        }
      } else {
        delete next[itemId];
      }
      await tx.gameConfig.upsert({
        where: { key },
        create: { key, value: JSON.parse(JSON.stringify(next)) },
        update: { value: JSON.parse(JSON.stringify(next)) },
      });
    }
  }

  async updateManufacturingRecipes(
    recipes: ManufacturingRecipeInput[],
    actor: AdminActor,
    reason?: string,
  ): Promise<ManufacturingRecipeInput[]> {
    const current = await this.getManufacturingRecipes();
    if (JSON.stringify(recipes) !== JSON.stringify(current)) {
      await this.write(
        [{ key: MANUFACTURING_CONFIG_KEY, value: { recipes } }],
        actor,
        reason,
        { before: current, after: recipes },
      );
    }
    return this.getManufacturingRecipes();
  }

  async getMiningConfig(
    items: MiningConfigView["items"] = [],
  ): Promise<MiningConfigView> {
    const { settings, weights } = await this.load();
    return {
      cooldownSeconds: settings.miningCooldownSeconds,
      miningXp: settings.miningXp,
      weights,
      items,
    };
  }
}
