import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  BotEquipmentSchema,
  type BotEquipmentInput,
  BotManufacturingStartSchema,
  type BotManufacturingStartInput,
  BotPlayerStartSchema,
  type BotPlayerStartInput,
  BotSellSchema,
  type BotSellInput,
  BotStatusReportSchema,
  type BotStatusReportInput,
  DiscordIdSchema,
  LeaderboardQuerySchema,
  type LeaderboardQueryInput,
} from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { BotAuthGuard } from "./bot-auth.guard";
import { BotService } from "./bot.service";

// Server-to-server routes for the separate Discord bot app. They are protected
// by BOT_API_SECRET and call the same game services as all other routes.
@Controller("bot")
@UseGuards(BotAuthGuard)
export class BotController {
  constructor(private readonly bot: BotService) {}

  @Post("players/start")
  @HttpCode(200)
  async start(
    @Body(new ZodValidationPipe(BotPlayerStartSchema)) body: BotPlayerStartInput,
  ) {
    return this.bot.start(body);
  }

  @Get("players/:discordId")
  async profile(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
  ) {
    return this.bot.profile(discordId);
  }

  @Post("players/:discordId/mine")
  @HttpCode(200)
  async mine(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
  ) {
    return this.bot.mine(discordId);
  }

  @Post("players/:discordId/explore")
  @HttpCode(200)
  async explore(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
  ) {
    return this.bot.explore(discordId);
  }

  @Get("players/:discordId/manufacturing")
  async manufacturing(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
  ) {
    return this.bot.manufacturingStatus(discordId);
  }

  @Post("players/:discordId/manufacturing/start")
  @HttpCode(200)
  async startManufacturing(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
    @Body(new ZodValidationPipe(BotManufacturingStartSchema)) body: BotManufacturingStartInput,
  ) {
    return this.bot.startManufacturing(discordId, body);
  }

  @Post("players/:discordId/manufacturing/collect")
  @HttpCode(200)
  async collectManufacturing(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
  ) {
    return this.bot.collectManufacturing(discordId);
  }

  @Get("players/:discordId/inventory")
  async inventory(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
  ) {
    return this.bot.getInventory(discordId);
  }

  @Post("players/:discordId/inventory/upgrade")
  @HttpCode(200)
  async upgradeInventory(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
  ) {
    return this.bot.upgradeInventory(discordId);
  }

  @Post("players/:discordId/sell")
  @HttpCode(200)
  async sell(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
    @Body(new ZodValidationPipe(BotSellSchema)) body: BotSellInput,
  ) {
    return this.bot.sell(discordId, body);
  }

  @Get("shop")
  async shop() {
    return this.bot.shop();
  }

  @Post("players/:discordId/shop/buy")
  @HttpCode(200)
  async buy(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
    @Body(new ZodValidationPipe(BotEquipmentSchema)) body: BotEquipmentInput,
  ) {
    return this.bot.buy(discordId, body);
  }

  @Post("players/:discordId/equipment/equip")
  @HttpCode(200)
  async equip(
    @Param("discordId", new ZodValidationPipe(DiscordIdSchema)) discordId: string,
    @Body(new ZodValidationPipe(BotEquipmentSchema)) body: BotEquipmentInput,
  ) {
    return this.bot.equip(discordId, body);
  }

  @Get("leaderboard")
  async leaderboard(
    @Query(new ZodValidationPipe(LeaderboardQuerySchema)) query: LeaderboardQueryInput,
  ) {
    return this.bot.leaderboard(query);
  }

  @Post("status")
  @HttpCode(200)
  async reportStatus(
    @Body(new ZodValidationPipe(BotStatusReportSchema)) body: BotStatusReportInput,
  ) {
    return this.bot.reportStatus(body);
  }
}
