import { Injectable, Optional } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  ACCESS_TOKEN_TTL_S,
  type GuestSessionInput,
  LOGIN_LOCKOUT_S,
  LOGIN_MAX_FAILURES,
  type LoginInput,
  type RegisterInput,
  SESSION_ABSOLUTE_TTL_S,
  type UserView,
} from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { hashPassword, needsRehash, verifyPassword } from "../../common/password";
import { FailureLockout } from "../../common/rate-limit";
import { AuthThrottleService } from "../../common/auth-throttle.service";
import { PrismaService } from "../../prisma/prisma.service";
import { TokenService } from "./token.service";

// The user fields the auth flow reads. The hash never leaves this module.
type UserRecord = {
  id: string;
  username: string | null;
  displayName: string;
  isGuest: boolean;
  isAdmin: boolean;
  bannedAt: Date | null;
  passwordHash: string | null;
};

export type AuthPayload = {
  user: UserView;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

// One message for a wrong name and a wrong password, so the answer tells nothing.
const WRONG_CREDENTIALS = "The username or password is not correct.";
const LOCKED_OUT = "Too many failed logins. Wait and try again.";

export function toUserView(user: UserRecord): UserView {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    isGuest: user.isGuest,
    isAdmin: user.isAdmin,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

@Injectable()
export class AuthService {
  // Fallback for direct construction in unit tests. The app uses the shared
  // PostgreSQL throttle injected by Nest.
  private readonly lockout = new FailureLockout(LOGIN_MAX_FAILURES, LOGIN_LOCKOUT_S * 1000);
  // Used to spend the same time when the username does not exist (M3).
  private dummyHash: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    @Optional() private readonly throttle?: AuthThrottleService,
  ) {}

  async register(input: RegisterInput): Promise<AuthPayload> {
    const taken = await this.prisma.user.findUnique({ where: { username: input.username } });
    // Keep registration responses uniform so callers cannot probe which names
    // already have accounts.
    if (taken) throw new AppError("UNAUTHENTICATED", WRONG_CREDENTIALS);

    const passwordHash = await hashPassword(input.password);
    let user: UserRecord;
    try {
      user = await this.prisma.user.create({
        data: {
          username: input.username,
          displayName: input.username,
          passwordHash,
          isGuest: false,
          lastLoginAt: new Date(),
        },
      });
    } catch (error) {
      // Two requests can pass the check above at the same time. The unique index wins.
      if (isUniqueViolation(error)) throw new AppError("UNAUTHENTICATED", WRONG_CREDENTIALS);
      throw error;
    }
    return this.startSession(user);
  }

  async login(input: LoginInput): Promise<AuthPayload> {
    const lockoutKey = input.username.toLowerCase();
    const lockedFor = await this.lockedFor(lockoutKey);
    if (lockedFor > 0) {
      throw new AppError("RATE_LIMITED", LOCKED_OUT, undefined, { retryAfterS: lockedFor });
    }

    const user = await this.prisma.user.findUnique({ where: { username: input.username } });
    const stored = user?.passwordHash ?? null;
    // Do the same work as a real check, so the time does not tell if the name exists.
    const ok = await verifyPassword(input.password, stored ?? (await this.dummy()));

    if (!user || !stored || !ok) {
      await this.recordFailure(lockoutKey);
      throw new AppError("UNAUTHENTICATED", WRONG_CREDENTIALS);
    }

    await this.clearFailures(lockoutKey);
    if (user.bannedAt) throw new AppError("ACCOUNT_BANNED");

    // An old hash is replaced with a hash that uses the current settings (M2).
    if (needsRehash(stored)) {
      const passwordHash = await hashPassword(input.password);
      await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    }

    // The admin panel shows this as the last login time.
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.startSession(user);
  }

  async guest(input: GuestSessionInput): Promise<AuthPayload> {
    const user = await this.prisma.user.create({
      data: { displayName: input.displayName, isGuest: true, lastLoginAt: new Date() },
    });
    return this.startSession(user);
  }

  // A refresh revokes the old session row and makes a new one, so a stolen
  // token stops working after the real user refreshes. A session also stops
  // after SESSION_ABSOLUTE_TTL_S, even with a fresh cookie (M1).
  // The user row is locked and the conditional revoke plus replacement session
  // are one transaction, so concurrent refreshes cannot both succeed and a ban
  // cannot race a new session into existence.
  async refresh(refreshToken: string | null): Promise<AuthPayload> {
    if (!refreshToken) throw new AppError("UNAUTHENTICATED");
    const { userId } = await this.tokens.verifyRefreshToken(refreshToken);
    const tokenHash = this.tokens.hashToken(refreshToken);
    const now = new Date();

    const outcome = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId}::uuid FOR UPDATE`;
      const session = await tx.session.findUnique({
        where: { tokenHash },
        include: { user: true },
      });
      if (
        !session ||
        session.userId !== userId ||
        session.revokedAt ||
        session.expiresAt.getTime() <= now.getTime()
      ) {
        throw new AppError("UNAUTHENTICATED");
      }

      if (session.user.bannedAt) {
        await tx.session.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: "banned" as const };
      }

      const startedAt = session.startedAt;
      if (now.getTime() - startedAt.getTime() > SESSION_ABSOLUTE_TTL_S * 1000) {
        await tx.session.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: "expired" as const };
      }

      const consumed = await tx.session.updateMany({
        where: { id: session.id, revokedAt: null, expiresAt: { gt: now } },
        data: { revokedAt: now },
      });
      if (consumed.count !== 1) throw new AppError("UNAUTHENTICATED");

      return {
        kind: "ok" as const,
        payload: await this.startSession(session.user, startedAt, tx),
      };
    });

    if (outcome.kind === "banned") throw new AppError("ACCOUNT_BANNED");
    if (outcome.kind === "expired") {
      throw new AppError("UNAUTHENTICATED", "This session is too old. Sign in again.");
    }
    return outcome.payload;
  }

  async logout(refreshToken: string | null): Promise<void> {
    if (!refreshToken) return;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: this.tokens.hashToken(refreshToken) },
    });
    if (!session || session.revokedAt) return;
    await this.prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string): Promise<UserView> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError("UNAUTHENTICATED");
    if (user.bannedAt) throw new AppError("ACCOUNT_BANNED");
    return toUserView(user);
  }

  private async lockedFor(key: string): Promise<number> {
    if (this.throttle) return this.throttle.lockedFor(key);
    return this.lockout.lockedFor(key);
  }

  private async recordFailure(key: string): Promise<void> {
    if (this.throttle) {
      await this.throttle.recordFailure(key, LOGIN_MAX_FAILURES, LOGIN_LOCKOUT_S * 1000);
      return;
    }
    this.lockout.recordFailure(key);
  }

  private async clearFailures(key: string): Promise<void> {
    if (this.throttle) {
      await this.throttle.clearFailures(key);
      return;
    }
    this.lockout.clearFailures(key);
  }

  private dummy(): Promise<string> {
    this.dummyHash ??= hashPassword("dummy-password-for-timing-only");
    return this.dummyHash;
  }

  private async startSession(
    user: UserRecord,
    startedAt: Date = new Date(),
    client?: Prisma.TransactionClient,
  ): Promise<AuthPayload> {
    const { refreshToken } = client
      ? await this.tokens.createSession(user.id, user.isGuest, startedAt, client)
      : await this.tokens.createSession(user.id, user.isGuest, startedAt);
    const accessToken = await this.tokens.createAccessToken(user.id, user.isGuest);
    return {
      user: toUserView(user),
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_TTL_S,
    };
  }
}
