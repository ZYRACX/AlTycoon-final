import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import type { AdminRole } from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { PrismaService } from "../../prisma/prisma.service";
import type { AuthRequest } from "../auth/jwt-auth.guard";
import { TokenService } from "../auth/token.service";
import type { AdminActor } from "../game/game.types";

export type AdminRequest = AuthRequest & { admin: AdminActor };

// The token must be valid AND the user must have is_admin = true in the database.
// The flag is set by the owner in PostgreSQL, so an admin cannot make another one.
// The optional admin_role narrows the rights of the panel (OWNER is the default
// for an old row that has is_admin = true and no role).
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AdminRequest>();
    const [scheme, token] = (request.headers.authorization ?? "").split(" ");
    if (scheme !== "Bearer" || !token) throw new AppError("UNAUTHENTICATED");

    const authUser = await this.tokens.verifyAccessToken(token);
    const user = await this.prisma.user.findUnique({
      where: { id: authUser.userId },
      select: { isAdmin: true, bannedAt: true, username: true, adminRole: true },
    });
    if (!user) throw new AppError("UNAUTHENTICATED");
    if (user.bannedAt) throw new AppError("ACCOUNT_BANNED");
    if (!user.isAdmin) throw new AppError("NOT_ALLOWED", "Only an admin can open this page.");

    const role: AdminRole = (user.adminRole as AdminRole | null) ?? "OWNER";
    request.user = authUser;
    request.admin = {
      id: authUser.userId,
      username: user.username ?? "admin",
      role,
    };
    return true;
  }
}
