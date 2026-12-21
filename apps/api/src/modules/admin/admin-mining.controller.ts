import { Body, Controller, Get, Patch, Query, UseGuards } from "@nestjs/common";
import {
  MineStatisticsQuerySchema,
  type MineStatisticsQueryInput,
  MiningConfigUpdateSchema,
  type MiningConfigUpdateInput,
} from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AdminActor } from "../game/game.types";
import { MiningService } from "../game/mining/mining.service";
import { CurrentAdmin, Roles } from "./admin.decorators";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

@Controller("admin/mining")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminMiningController {
  constructor(private readonly mining: MiningService) {}

  @Get("config")
  async config() {
    return this.mining.getConfig();
  }

  @Patch("config")
  @Roles("OWNER", "ADMINISTRATOR")
  async updateConfig(
    @CurrentAdmin() admin: AdminActor,
    @Body(new ZodValidationPipe(MiningConfigUpdateSchema)) body: MiningConfigUpdateInput,
  ) {
    return this.mining.updateConfig(body, admin);
  }

  @Get("statistics")
  async statistics(
    @Query(new ZodValidationPipe(MineStatisticsQuerySchema)) query: MineStatisticsQueryInput,
  ) {
    return this.mining.statistics(query.mineId);
  }
}
