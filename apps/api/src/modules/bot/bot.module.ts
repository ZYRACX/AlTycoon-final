import { Module } from "@nestjs/common";
import { GameModule } from "../game/game.module";
import { BotAuthGuard } from "./bot-auth.guard";
import { BotController } from "./bot.controller";
import { BotService } from "./bot.service";
import { BotStatusService } from "./bot-status.service";

@Module({
  imports: [GameModule],
  controllers: [BotController],
  providers: [BotAuthGuard, BotService, BotStatusService],
  exports: [BotStatusService],
})
export class BotModule {}
