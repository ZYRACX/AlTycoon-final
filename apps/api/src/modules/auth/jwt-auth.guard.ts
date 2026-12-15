import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError } from "../../common/errors/app-error";
import { PrismaService } from "../../prisma/prisma.service";
import { type AuthUser, TokenService } from "./token.service";

export type AuthRequest = Request & { user: AuthUser };

// Reads "Authorization: Bearer <token>" and puts the user on the request.
// It also reads the user row, so a ban stops the open token at once
// (SECURITY_BUGS_REPORT.md H3).
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const [scheme, token] = (request.headers.authorization ?? "").split(" ");
    if (scheme !== "Bearer" || !token) throw new AppError("UNAUTHENTICATED");

    const user = await this.tokens.verifyAccessToken(token);
    const row = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: { bannedAt: true },
    });
    if (!row) throw new AppError("UNAUTHENTICATED");
    if (row.bannedAt) throw new AppError("ACCOUNT_BANNED");

    request.user = user;
    return true;
  }
}
