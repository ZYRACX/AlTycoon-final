import { Injectable } from "@nestjs/common";
import type { GameConfig } from "@prisma/client";
import {
  DEFAULT_MINING_WEIGHTS,
  GAME_SETTING_DEFAULTS,
  GAME_SETTING_KEYS,
  MINING_WEIGHTS_KEY,
  type EconomyConfigUpdateInput,
  type GameSettingsView,
  type MiningConfigUpdateInput,
  type MiningConfigView,
  type SettingsUpdateInput,
} from "@tycoon/shared";
import { PrismaService } from "../../../prisma/prisma.service";
import { AuditService } from "../audit.service";
import type { AdminActor } from "../game.types";

const CACHE_TTL_MS = 30_000;

type ConfigSet = {
  settings: GameSettingsView;
  weights: Record<string, number>;
};

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asWeights(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...DEFAULT_MINING_WEIGHTS };
  }
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) out[key] = raw;
  }
  return Object.keys(out).length > 0 ? out : { ...DEFAULT_MINING_WEIGHTS };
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
          in: [...Object.values(GAME_SETTING_KEYS), MINING_WEIGHTS_KEY],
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

    const value: ConfigSet = { settings, weights };
    this.cache = { at: Date.now(), value };
    return value;
  }

  async getSettings(): Promise<GameSettingsView> {
    return (await this.load()).settings;
  }

  async getWeights(): Promise<Record<string, number>> {
    return (await this.load()).weights;
  }

  private async write(
    entries: { key: string; value: unknown }[],
    actor: AdminActor,
    reason: string | undefined,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        await tx.gameConfig.upsert({
          where: { key: entry.key },
          create: { key: entry.key, value: JSON.parse(JSON.stringify(entry.value)) },
          update: { value: JSON.parse(JSON.stringify(entry.value)) },
        });
      }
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
    resources: MiningConfigView["resources"],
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
    if (entries.length > 0) await this.write(entries, actor, input.reason);
    return this.getMiningConfig(resources);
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

  async getMiningConfig(
    resources: MiningConfigView["resources"] = [],
  ): Promise<MiningConfigView> {
    const { settings, weights } = await this.load();
    return {
      cooldownSeconds: settings.miningCooldownSeconds,
      miningXp: settings.miningXp,
      weights,
      resources,
    };
  }
}
