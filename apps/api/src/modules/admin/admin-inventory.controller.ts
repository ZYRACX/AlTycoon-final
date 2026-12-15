import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import {
  InventoryHistoryQuerySchema,
  type InventoryHistoryQueryInput,
  InventoryListQuerySchema,
  type InventoryListQueryInput,
} from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { InventoryService } from "../game/inventory/inventory.service";
import { ItemsService } from "../game/items/items.service";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

@Controller("admin/inventory")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminInventoryController {
  constructor(
    private readonly items: ItemsService,
    private readonly inventory: InventoryService,
  ) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(InventoryListQuerySchema)) query: InventoryListQueryInput,
  ) {
    return this.items.listInventoryAdmin(query);
  }

  @Get("history")
  async history(
    @Query(new ZodValidationPipe(InventoryHistoryQuerySchema))
    query: InventoryHistoryQueryInput,
  ) {
    return this.inventory.history(query);
  }
}
