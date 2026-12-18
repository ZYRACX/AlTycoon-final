import { Injectable } from "@nestjs/common";
import type {
  BotEquipmentInput,
  BotLeaderboardResult,
  BotManufacturingStartInput,
  BotPlayerStartInput,
  BotSellInput,
  BotShopView,
  BotStartResult,
  BotStatusAck,
  BotStatusReportInput,
  EquipmentPurchaseResult,
  EquipmentView,
  ExplorationResult,
  InventoryView,
  InventoryUpgradeResult,
  LeaderboardQueryInput,
  ManufacturingCollectResult,
  ManufacturingStatusView,
  MiningResult,
  PlayerProfile,
  SellResultView,
} from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { GameConfigService } from "../game/config/game-config.service";
import { EconomyService } from "../game/economy/economy.service";
import { EquipmentService } from "../game/equipment/equipment.service";
import { ExplorationService } from "../game/exploration/exploration.service";
import { InventoryService } from "../game/inventory/inventory.service";
import { ManufacturingService } from "../game/manufacturing/manufacturing.service";
import { MiningService } from "../game/mining/mining.service";
import { PlayersService } from "../game/players/players.service";
import { BotStatusService } from "./bot-status.service";

// Every bot request goes through these same game services as every other
// caller. The bot never reads or writes the database by itself.
@Injectable()
export class BotService {
  constructor(
    private readonly players: PlayersService,
    private readonly mining: MiningService,
    private readonly exploration: ExplorationService,
    private readonly manufacturing: ManufacturingService,
    private readonly inventory: InventoryService,
    private readonly economy: EconomyService,
    private readonly equipment: EquipmentService,
    private readonly config: GameConfigService,
    private readonly status: BotStatusService,
  ) {}

  private async playable(discordId: string): Promise<PlayerProfile> {
    const profile = await this.players.getByDiscordId(discordId);
    if (profile.bannedAt) throw new AppError("ACCOUNT_BANNED");
    return profile;
  }

  async start(input: BotPlayerStartInput): Promise<BotStartResult> {
    const { player, created } = await this.players.findOrCreateByDiscord(
      input.discordId,
      input.username ?? null,
      input.displayName ?? null,
    );
    if (player.bannedAt) throw new AppError("ACCOUNT_BANNED");
    return { profile: await this.players.toProfile(player), created };
  }

  async profile(discordId: string): Promise<PlayerProfile> {
    return this.playable(discordId);
  }

  async mine(discordId: string): Promise<MiningResult> {
    const player = await this.playable(discordId);
    return this.mining.mine(player.id);
  }

  async explore(discordId: string): Promise<ExplorationResult> {
    const player = await this.playable(discordId);
    return this.exploration.explore(player.id);
  }

  async manufacturingStatus(discordId: string): Promise<ManufacturingStatusView> {
    const player = await this.playable(discordId);
    return this.manufacturing.status(player.id);
  }

  async startManufacturing(
    discordId: string,
    input: BotManufacturingStartInput,
  ): Promise<ManufacturingStatusView> {
    const player = await this.playable(discordId);
    return this.manufacturing.start(player.id, input.recipeId, input.quantity ?? 1);
  }

  async collectManufacturing(discordId: string): Promise<ManufacturingCollectResult> {
    const player = await this.playable(discordId);
    return this.manufacturing.collect(player.id);
  }

  async getInventory(discordId: string): Promise<InventoryView> {
    const player = await this.playable(discordId);
    return this.inventory.getInventory(player.id);
  }

  async upgradeInventory(discordId: string): Promise<InventoryUpgradeResult> {
    const player = await this.playable(discordId);
    return this.inventory.upgradeCapacity(player.id);
  }

  async sell(discordId: string, input: BotSellInput): Promise<SellResultView> {
    const player = await this.playable(discordId);
    if (!input.itemId) return this.economy.sellAll(player.id);
    return this.economy.sellItem(player.id, input.itemId, input.quantity);
  }

  async shop(): Promise<BotShopView> {
    const [settings, equipment] = await Promise.all([
      this.config.getSettings(),
      this.equipment.listActive(),
    ]);
    return { enabled: settings.shopEnabled, equipment };
  }

  async buy(discordId: string, input: BotEquipmentInput): Promise<EquipmentPurchaseResult> {
    const player = await this.playable(discordId);
    return this.equipment.buy(player.id, input.equipmentId);
  }

  async equip(discordId: string, input: BotEquipmentInput): Promise<EquipmentView> {
    const player = await this.playable(discordId);
    return this.equipment.equip(player.id, input.equipmentId);
  }

  async leaderboard(query: LeaderboardQueryInput): Promise<BotLeaderboardResult> {
    return { players: await this.players.leaderboard(query) };
  }

  reportStatus(input: BotStatusReportInput): BotStatusAck {
    return this.status.update(input);
  }
}
