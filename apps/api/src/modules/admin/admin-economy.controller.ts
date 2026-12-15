import { Body, Controller, Get, Patch, Query, UseGuards } from "@nestjs/common";
import {
  EconomyConfigUpdateSchema,
  type EconomyConfigUpdateInput,
  TransactionListQuerySchema,
  type TransactionListQueryInput,
} from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { GameConfigService } from "../game/config/game-config.service";
import { EconomyService } from "../game/economy/economy.service";
import type { AdminActor } from "../game/game.types";
import { CurrentAdmin, Roles } from "./admin.decorators";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

@Controller("admin/economy")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminEconomyController {
  constructor(
    private readonly economy: EconomyService,
    private readonly config: GameConfigService,
  ) {}

  @Get("overview")
  async overview() {
    return this.economy.overview();
  }

  @Get("transactions")
  async transactions(
    @Query(new ZodValidationPipe(TransactionListQuerySchema)) query: TransactionListQueryInput,
  ) {
    return this.economy.listTransactions(query);
  }

  @Get("statistics")
  async statistics() {
    return this.economy.statistics();
  }

  @Get("config")
  async getConfig() {
    return this.config.getSettings();
  }

  @Patch("config")
  @Roles("OWNER", "ADMINISTRATOR")
  async updateConfig(
    @CurrentAdmin() admin: AdminActor,
    @Body(new ZodValidationPipe(EconomyConfigUpdateSchema)) body: EconomyConfigUpdateInput,
  ) {
    return this.config.updateEconomyConfig(body, admin);
  }
}
