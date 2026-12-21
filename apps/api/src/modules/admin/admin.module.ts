import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { BotModule } from "../bot/bot.module";
import { GameModule } from "../game/game.module";
import { AdminAccountController } from "./admin-account.controller";
import { AdminAuditController } from "./admin-audit.controller";
import { AdminDiscordController } from "./admin-discord.controller";
import { AdminEconomyController } from "./admin-economy.controller";
import { AdminEquipmentController } from "./admin-equipment.controller";
import { AdminExplorationController } from "./admin-exploration.controller";
import { AdminInventoryController } from "./admin-inventory.controller";
import { AdminItemsController } from "./admin-items.controller";
import { AdminManufacturingController } from "./admin-manufacturing.controller";
import { AdminMinesController } from "./admin-mines.controller";
import { AdminMiningController } from "./admin-mining.controller";
import { AdminPlayersController } from "./admin-players.controller";
import { AdminSettingsController } from "./admin-settings.controller";
import { AdminSystemAnalysisController } from "./admin-system-analysis.controller";
import { AdminRoleGuard } from "./admin-role.guard";
import { AdminController } from "./admin.controller";
import { AdminGuard } from "./admin.guard";
import { AdminService } from "./admin.service";
import { DashboardService } from "./dashboard.service";
import { SystemAnalysisService } from "./system-analysis.service";
import { AdminDashboardController } from "./admin-dashboard.controller";

// The admin panel API: existing user search and bans plus game management.
@Module({
  imports: [AuthModule, GameModule, BotModule],
  controllers: [
    AdminController,
    AdminAccountController,
    AdminDashboardController,
    AdminPlayersController,
    AdminItemsController,
    AdminInventoryController,
    AdminEconomyController,
    AdminMinesController,
    AdminMiningController,
    AdminExplorationController,
    AdminManufacturingController,
    AdminEquipmentController,
    AdminDiscordController,
    AdminAuditController,
    AdminSettingsController,
    AdminSystemAnalysisController,
  ],
  providers: [AdminService, AdminGuard, AdminRoleGuard, DashboardService, SystemAnalysisService],
})
export class AdminModule {}
