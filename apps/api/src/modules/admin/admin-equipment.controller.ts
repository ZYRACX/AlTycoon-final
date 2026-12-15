import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  EquipmentCreateSchema,
  type EquipmentCreateInput,
  EquipmentIdSchema,
  EquipmentUpdateSchema,
  type EquipmentUpdateInput,
} from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AdminActor } from "../game/game.types";
import { EquipmentService } from "../game/equipment/equipment.service";
import { CurrentAdmin, Roles } from "./admin.decorators";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

@Controller("admin/equipment")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminEquipmentController {
  constructor(private readonly equipment: EquipmentService) {}

  @Get()
  async list() {
    return { equipment: await this.equipment.listAll() };
  }

  @Get(":id")
  async get(@Param("id", new ZodValidationPipe(EquipmentIdSchema)) id: string) {
    return this.equipment.get(id);
  }

  @Post()
  @Roles("OWNER", "ADMINISTRATOR")
  async create(
    @CurrentAdmin() admin: AdminActor,
    @Body(new ZodValidationPipe(EquipmentCreateSchema)) body: EquipmentCreateInput,
  ) {
    return this.equipment.create(body, admin);
  }

  @Patch(":id")
  @Roles("OWNER", "ADMINISTRATOR")
  async update(
    @CurrentAdmin() admin: AdminActor,
    @Param("id", new ZodValidationPipe(EquipmentIdSchema)) id: string,
    @Body(new ZodValidationPipe(EquipmentUpdateSchema)) body: EquipmentUpdateInput,
  ) {
    return this.equipment.update(id, body, admin);
  }

  @Delete(":id")
  @Roles("OWNER", "ADMINISTRATOR")
  async disable(
    @CurrentAdmin() admin: AdminActor,
    @Param("id", new ZodValidationPipe(EquipmentIdSchema)) id: string,
  ) {
    return this.equipment.disable(id, admin);
  }
}
