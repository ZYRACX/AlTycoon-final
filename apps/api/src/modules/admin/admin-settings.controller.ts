import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import { SettingsUpdateSchema, type SettingsUpdateInput } from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { GameConfigService } from "../game/config/game-config.service";
import type { AdminActor } from "../game/game.types";
import { CurrentAdmin, Roles } from "./admin.decorators";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

@Controller("admin/settings")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminSettingsController {
  constructor(private readonly config: GameConfigService) {}

  @Get()
  async get() {
    return this.config.getSettings();
  }

  @Patch()
  @Roles("OWNER", "ADMINISTRATOR")
  async update(
    @CurrentAdmin() admin: AdminActor,
    @Body(new ZodValidationPipe(SettingsUpdateSchema)) body: SettingsUpdateInput,
  ) {
    return this.config.updateSettings(body, admin);
  }
}
