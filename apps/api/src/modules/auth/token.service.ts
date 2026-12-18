import { createHash, randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import type { Prisma } from "@prisma/client";
import { ACCESS_TOKEN_TTL_S, REFRESH_TOKEN_TTL_S } from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { PrismaService } from "../../prisma/prisma.service";

export type AuthUser = {
  userId: string;
  isGuest: boolean;
};

function isExpiredError(error: unknown): boolean {
  return error instanceof Error && error.name === "TokenExpiredError";
}

// Signs the access token, and makes and checks the refresh token.
// The refresh token row holds only a hash. See docs/architecture.md §5.
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  private secret(name: "JWT_ACCESS_SECRET" | "JWT_REFRESH_SECRET"): string {
    const value = this.config.get<string>(name);
    if (!value) throw new AppError("INTERNAL", `${name} is not set.`);
    return value;
  }

  hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  async createAccessToken(userId: string, isGuest: boolean): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId, isGuest },
      { secret: this.secret("JWT_ACCESS_SECRET"), expiresIn: ACCESS_TOKEN_TTL_S },
    );
  }

  // `startedAt` is the time of the first login of this session chain. A refresh
  // carries it over, so a session cannot be renewed forever
  // (SECURITY_BUGS_REPORT.md M1). A caller can pass its transaction client so
  // the old session revoke and the new session row commit together.
  async createSession(
    userId: string,
    isGuest: boolean,
    startedAt: Date = new Date(),
    client: Pick<Prisma.TransactionClient, "session"> | PrismaService = this.prisma,
  ): Promise<{ refreshToken: string }> {
    const id = randomUUID();
    const refreshToken = await this.jwt.signAsync(
      { sub: userId, sid: id, isGuest },
      { secret: this.secret("JWT_REFRESH_SECRET"), expiresIn: REFRESH_TOKEN_TTL_S },
    );
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_S * 1000);
    await client.session.create({
      data: { id, userId, tokenHash: this.hashToken(refreshToken), expiresAt, startedAt },
    });
    return { refreshToken };
  }

  async verifyAccessToken(token: string): Promise<AuthUser> {
    let payload: { sub?: unknown; isGuest?: unknown };
    try {
      payload = await this.jwt.verifyAsync<{ sub?: unknown; isGuest?: unknown }>(token, {
        secret: this.secret("JWT_ACCESS_SECRET"),
      });
    } catch (error) {
      throw new AppError(isExpiredError(error) ? "TOKEN_EXPIRED" : "UNAUTHENTICATED");
    }
    if (typeof payload.sub !== "string") throw new AppError("UNAUTHENTICATED");
    return { userId: payload.sub, isGuest: payload.isGuest === true };
  }

  // Checks the signature of the refresh token. The caller checks the session row.
  async verifyRefreshToken(token: string): Promise<{ userId: string; sessionId: string }> {
    let payload: { sub?: unknown; sid?: unknown };
    try {
      payload = await this.jwt.verifyAsync<{ sub?: unknown; sid?: unknown }>(token, {
        secret: this.secret("JWT_REFRESH_SECRET"),
      });
    } catch {
      throw new AppError("UNAUTHENTICATED");
    }
    if (typeof payload.sub !== "string" || typeof payload.sid !== "string") {
      throw new AppError("UNAUTHENTICATED");
    }
    return { userId: payload.sub, sessionId: payload.sid };
  }
}
