import { Controller, Get, UseGuards } from "@nestjs/common";
import type { AdminActor } from "../game/game.types";
import { CurrentAdmin } from "./admin.decorators";
import { AdminGuard } from "./admin.guard";

@Controller("admin/account")
@UseGuards(AdminGuard)
export class AdminAccountController {
  @Get("me")
  me(@CurrentAdmin() admin: AdminActor): { admin: AdminActor } {
    return { admin };
  }
}
