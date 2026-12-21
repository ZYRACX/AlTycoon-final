import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import {
  MineCreateSchema,
  type MineCreateInput,
  MineIdSchema,
  MineUpdateSchema,
  type MineUpdateInput,
  ADMIN_REASON_MAX,
} from "@tycoon/shared";
import { z } from "zod";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AdminActor } from "../game/game.types";
import { MineService } from "../game/mines/mine.service";
import { CurrentAdmin, Roles } from "./admin.decorators";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

// Mine management. Today one mine exists (`starter_mine`); these routes manage
// every mine the same way so the future multi-mine plan needs no new API shape.
const DisableMineQuerySchema = z
  .object({ reason: z.string().trim().max(ADMIN_REASON_MAX).optional() })
  .strict();

@Controller("admin/mines")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminMinesController {
  constructor(private readonly mines: MineService) {}

  @Get()
  async list() {
    return { mines: await this.mines.listMines() };
  }

  @Get(":id")
  async get(@Param("id", new ZodValidationPipe(MineIdSchema)) id: string) {
    return this.mines.getMine(id);
  }

  @Post()
  @Roles("OWNER", "ADMINISTRATOR")
  async create(
    @CurrentAdmin() admin: AdminActor,
    @Body(new ZodValidationPipe(MineCreateSchema)) body: MineCreateInput,
  ) {
    return this.mines.createMine(body, admin);
  }

  @Patch(":id")
  @Roles("OWNER", "ADMINISTRATOR")
  async update(
    @CurrentAdmin() admin: AdminActor,
    @Param("id", new ZodValidationPipe(MineIdSchema)) id: string,
    @Body(new ZodValidationPipe(MineUpdateSchema)) body: MineUpdateInput,
  ) {
    return this.mines.updateMine(id, body, admin);
  }

  @Delete(":id")
  @Roles("OWNER", "ADMINISTRATOR")
  async disable(
    @CurrentAdmin() admin: AdminActor,
    @Param("id", new ZodValidationPipe(MineIdSchema)) id: string,
    @Query(new ZodValidationPipe(DisableMineQuerySchema)) query: { reason?: string },
  ) {
    return this.mines.disableMine(id, admin, query.reason);
  }
}
