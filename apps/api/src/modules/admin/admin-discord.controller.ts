import { Controller, Get, HttpCode, Post, UseGuards } from "@nestjs/common";
import { DISCORD_COMMANDS } from "@tycoon/shared";
import { BotStatusService } from "../bot/bot-status.service";
import { Roles } from "./admin.decorators";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

@Controller("admin/discord")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminDiscordController {
  constructor(private readonly botStatus: BotStatusService) {}

  @Get("status")
  status() {
    return this.botStatus.statusView();
  }

  @Get("commands")
  commands() {
    return { commands: DISCORD_COMMANDS };
  }

  @Get("emojis")
  emojis() {
    return this.botStatus.emojiView();
  }

  @Post("emojis/refresh")
  @HttpCode(200)
  @Roles("OWNER", "ADMINISTRATOR")
  refreshEmojis() {
    this.botStatus.requestEmojiRefresh();
    return this.botStatus.emojiView();
  }
}
