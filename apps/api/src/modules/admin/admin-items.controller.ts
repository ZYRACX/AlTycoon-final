import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ItemCreateSchema,
  type ItemCreateInput,
  ItemIdSchema,
  ItemListQuerySchema,
  type ItemListQueryInput,
  ItemUpdateSchema,
  type ItemUpdateInput,
} from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { CurrentAdmin, Roles } from "./admin.decorators";
import type { AdminActor } from "../game/game.types";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";
import { ItemsService } from "../game/items/items.service";

@Controller("admin/items")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminItemsController {
  constructor(private readonly items: ItemsService) {}

  @Get()
  async list(@Query(new ZodValidationPipe(ItemListQuerySchema)) query: ItemListQueryInput) {
    return this.items.list(query);
  }

  @Get(":id")
  async get(@Param("id", new ZodValidationPipe(ItemIdSchema)) id: string) {
    return this.items.get(id);
  }

  @Post()
  @Roles("OWNER", "ADMINISTRATOR")
  async create(
    @CurrentAdmin() admin: AdminActor,
    @Body(new ZodValidationPipe(ItemCreateSchema)) body: ItemCreateInput,
  ) {
    return this.items.create(body, admin);
  }

  @Patch(":id")
  @Roles("OWNER", "ADMINISTRATOR")
  async update(
    @CurrentAdmin() admin: AdminActor,
    @Param("id", new ZodValidationPipe(ItemIdSchema)) id: string,
    @Body(new ZodValidationPipe(ItemUpdateSchema)) body: ItemUpdateInput,
  ) {
    return this.items.update(id, body, admin);
  }

  @Delete(":id")
  @Roles("OWNER", "ADMINISTRATOR")
  async disable(
    @CurrentAdmin() admin: AdminActor,
    @Param("id", new ZodValidationPipe(ItemIdSchema)) id: string,
  ) {
    return this.items.disable(id, admin);
  }
}
