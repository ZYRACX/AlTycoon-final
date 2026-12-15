import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import {
  AdminSearchSchema,
  type AdminSearchInput,
  type AdminUserDetail,
  type AdminUserSummary,
  BanUserSchema,
  type BanUserInput,
  UserIdSchema,
} from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthUser } from "../auth/token.service";
import { Roles } from "./admin.decorators";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";
import { AdminService } from "./admin.service";

// The admin panel. Every route needs a token AND is_admin = true. See docs/api.md §12.
@Controller("admin/users")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  async search(
    @Query(new ZodValidationPipe(AdminSearchSchema)) query: AdminSearchInput,
  ): Promise<{ users: AdminUserSummary[] }> {
    return { users: await this.admin.search(query.query, query.limit) };
  }

  @Get(":id")
  async detail(
    @Param("id", new ZodValidationPipe(UserIdSchema)) id: string,
  ): Promise<AdminUserDetail> {
    return this.admin.detail(id);
  }

  @Post(":id/ban")
  @HttpCode(200)
  @Roles("OWNER", "ADMINISTRATOR", "MODERATOR")
  async ban(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodValidationPipe(UserIdSchema)) id: string,
    @Body(new ZodValidationPipe(BanUserSchema)) body: BanUserInput,
  ): Promise<AdminUserDetail> {
    return this.admin.ban(user.userId, id, body.reason);
  }

  @Post(":id/unban")
  @HttpCode(200)
  @Roles("OWNER", "ADMINISTRATOR", "MODERATOR")
  async unban(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodValidationPipe(UserIdSchema)) id: string,
  ): Promise<AdminUserDetail> {
    return this.admin.unban(user.userId, id);
  }
}
