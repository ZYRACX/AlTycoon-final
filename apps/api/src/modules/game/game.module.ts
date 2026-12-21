import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AuditService } from "./audit.service";
import { GameConfigService } from "./config/game-config.service";
import { CooldownsService } from "./cooldowns/cooldowns.service";
import { EconomyService } from "./economy/economy.service";
import { EquipmentService } from "./equipment/equipment.service";
import { ExplorationService } from "./exploration/exploration.service";
import { InventoryService } from "./inventory/inventory.service";
import { ItemsService } from "./items/items.service";
import { LevelingService } from "./leveling/leveling.service";
import { ManufacturingService } from "./manufacturing/manufacturing.service";
import { MineService } from "./mines/mine.service";
import { MiningService } from "./mining/mining.service";
import { PlayersService } from "./players/players.service";
import { GameGateway } from "./game.gateway";

// The shared domain layer. REST controllers and the Discord adapter call these
// services; neither interface calculates rewards or writes game data by itself.
@Module({
  imports: [AuthModule],
  providers: [
    GameGateway,
    AuditService,
    GameConfigService,
    LevelingService,
    CooldownsService,
    ItemsService,
    InventoryService,
    EconomyService,
    EquipmentService,
    PlayersService,
    MineService,
    MiningService,
    ManufacturingService,
    ExplorationService,
  ],
  exports: [
    AuditService,
    GameConfigService,
    LevelingService,
    CooldownsService,
    ItemsService,
    InventoryService,
    EconomyService,
    EquipmentService,
    PlayersService,
    MineService,
    MiningService,
    ManufacturingService,
    ExplorationService,
  ],
})
export class GameModule {}
