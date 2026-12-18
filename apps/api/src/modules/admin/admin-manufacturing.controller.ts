import { Body, Controller, Delete, Get, Param, Patch, UseGuards } from "@nestjs/common";
import {
  ManufacturingConfigUpdateSchema,
  type ManufacturingConfigUpdateInput,
  UserIdSchema,
} from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AdminActor } from "../game/game.types";
import { ManufacturingService } from "../game/manufacturing/manufacturing.service";
import { CurrentAdmin, Roles } from "./admin.decorators";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

@Controller("admin/manufacturing")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminManufacturingController {
  constructor(private readonly manufacturing: ManufacturingService) {}

  @Get("config")
  async config() {
    return this.manufacturing.configured();
  }

  @Patch("config")
  @Roles("OWNER", "ADMINISTRATOR")
  async updateConfig(
    @CurrentAdmin() admin: AdminActor,
    @Body(new ZodValidationPipe(ManufacturingConfigUpdateSchema))
    body: ManufacturingConfigUpdateInput,
  ) {
    return this.manufacturing.updateConfigured(body, admin);
  }

  @Delete("jobs/:playerId")
  @Roles("OWNER", "ADMINISTRATOR")
  async cancelJob(
    @CurrentAdmin() admin: AdminActor,
    @Param("playerId", new ZodValidationPipe(UserIdSchema)) playerId: string,
  ) {
    return this.manufacturing.cancelByAdmin(playerId, admin);
  }
}
