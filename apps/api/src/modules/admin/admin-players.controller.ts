import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  BalanceAdjustmentSchema,
  type BalanceAdjustmentInput,
  type InventoryView,
  PlayerItemChangeSchema,
  type PlayerItemChangeInput,
  PlayerListQuerySchema,
  PlayerActivityQuerySchema,
  type PlayerActivityQueryInput,
  type PlayerListQueryInput,
  PlayerUpdateSchema,
  type PlayerUpdateInput,
  TransactionListQuerySchema,
  type TransactionListQueryInput,
  UserIdSchema,
} from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { EconomyService } from "../game/economy/economy.service";
import { InventoryService } from "../game/inventory/inventory.service";
import { PlayersService } from "../game/players/players.service";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";
import { CurrentAdmin, Roles } from "./admin.decorators";
import type { AdminActor } from "../game/game.types";

@Controller("admin/players")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminPlayersController {
  constructor(
    private readonly players: PlayersService,
    private readonly economy: EconomyService,
    private readonly inventory: InventoryService,
  ) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(PlayerListQuerySchema)) query: PlayerListQueryInput,
  ) {
    return this.players.adminList(query);
  }

  @Get(":id")
  async detail(@Param("id", new ZodValidationPipe(UserIdSchema)) id: string) {
    return this.players.adminDetail(id);
  }

  @Get(":id/activity")
  async activity(
    @Param("id", new ZodValidationPipe(UserIdSchema)) id: string,
    @Query(new ZodValidationPipe(PlayerActivityQuerySchema)) query: PlayerActivityQueryInput,
  ) {
    return this.players.adminActivity(id, query);
  }

  @Patch(":id")
  @Roles("OWNER", "ADMINISTRATOR", "MODERATOR")
  async update(
    @CurrentAdmin() admin: AdminActor,
    @Param("id", new ZodValidationPipe(UserIdSchema)) id: string,
    @Body(new ZodValidationPipe(PlayerUpdateSchema)) body: PlayerUpdateInput,
  ) {
    return this.players.adminUpdate(id, body, admin);
  }

  @Get(":id/inventory")
  async inventoryOf(
    @Param("id", new ZodValidationPipe(UserIdSchema)) id: string,
  ): Promise<InventoryView> {
    const detail = await this.players.adminDetail(id);
    return detail.inventory;
  }

  @Get(":id/transactions")
  async transactionsOf(
    @Param("id", new ZodValidationPipe(UserIdSchema)) id: string,
    @Query(new ZodValidationPipe(TransactionListQuerySchema)) query: TransactionListQueryInput,
  ) {
    return this.economy.listTransactions({ ...query, playerId: id });
  }

  @Post(":id/balance-adjustments")
  @HttpCode(200)
  @Roles("OWNER", "ADMINISTRATOR")
  async adjustBalance(
    @CurrentAdmin() admin: AdminActor,
    @Param("id", new ZodValidationPipe(UserIdSchema)) id: string,
    @Body(new ZodValidationPipe(BalanceAdjustmentSchema)) body: BalanceAdjustmentInput,
  ) {
    return this.economy.adjustBalance(id, body, admin);
  }

  @Post(":id/items")
  @HttpCode(200)
  @Roles("OWNER", "ADMINISTRATOR")
  async changeItems(
    @CurrentAdmin() admin: AdminActor,
    @Param("id", new ZodValidationPipe(UserIdSchema)) id: string,
    @Body(new ZodValidationPipe(PlayerItemChangeSchema)) body: PlayerItemChangeInput,
  ) {
    return this.inventory.adminChange(id, body, admin);
  }
}
