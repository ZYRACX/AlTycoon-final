import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import { ExplorationConfigUpdateSchema, type ExplorationConfigUpdateInput } from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AdminActor } from "../game/game.types";
import { ExplorationService } from "../game/exploration/exploration.service";
import { CurrentAdmin, Roles } from "./admin.decorators";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

@Controller("admin/exploration")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminExplorationController {
  constructor(private readonly exploration: ExplorationService) {}

  @Get("config")
  async config() {
    return this.exploration.getConfig();
  }

  @Patch("config")
  @Roles("OWNER", "ADMINISTRATOR")
  async updateConfig(
    @CurrentAdmin() admin: AdminActor,
    @Body(new ZodValidationPipe(ExplorationConfigUpdateSchema))
    body: ExplorationConfigUpdateInput,
  ) {
    return this.exploration.updateConfig(body, admin);
  }
}
