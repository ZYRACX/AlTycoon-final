import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

// Shared, atomic auth throttling stored in PostgreSQL. Every API instance and
// every restart sees the same counters and login lockouts.
const LOCKOUT_EPOCH = new Date(0);

export type RateLimitResult = { allowed: boolean; retryAfterS: number };

@Injectable()
export class AuthThrottleService {
  constructor(private readonly prisma: PrismaService) {}

  // Fixed-window counter. The single upsert is atomic across callers.
  async hit(
    key: string,
    limit: number,
    windowMs: number,
    now: Date = new Date(),
  ): Promise<RateLimitResult> {
    const nowMs = now.getTime();
    const resetAt = new Date(nowMs + windowMs);
    const rows = await this.prisma.$queryRaw<{ count: number; reset_at: Date }[]>`
      INSERT INTO "rate_limit_bucket" ("key", "count", "reset_at")
      VALUES (${key}, 1, ${resetAt})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "rate_limit_bucket"."reset_at" <= ${now} THEN 1
          ELSE "rate_limit_bucket"."count" + 1
        END,
        "reset_at" = CASE
          WHEN "rate_limit_bucket"."reset_at" <= ${now} THEN ${resetAt}
          ELSE "rate_limit_bucket"."reset_at"
        END
      RETURNING "count", "reset_at"
    `;
    const row = rows[0];
    if (!row) {
      return { allowed: false, retryAfterS: Math.max(1, Math.ceil(windowMs / 1000)) };
    }
    const allowed = row.count <= limit;
    const retryAfterS = allowed
      ? 0
      : Math.max(1, Math.ceil((row.reset_at.getTime() - nowMs) / 1000));
    return { allowed, retryAfterS };
  }

  async lockedFor(key: string, now: Date = new Date()): Promise<number> {
    const row = await this.prisma.authFailureLockout.findUnique({ where: { key } });
    if (!row) return 0;
    const left = row.lockedUntil.getTime() - now.getTime();
    return left > 0 ? Math.ceil(left / 1000) : 0;
  }

  // Adds one failure in a single atomic statement. A lock that is over starts a
  // fresh count; reaching maxFailures sets the lock time.
  async recordFailure(
    key: string,
    maxFailures: number,
    lockoutMs: number,
    now: Date = new Date(),
  ): Promise<void> {
    const lockUntil = new Date(now.getTime() + lockoutMs);
    await this.prisma.$executeRaw`
      INSERT INTO "auth_failure_lockout" AS lockout
        ("key", "failures", "locked_until", "updated_at")
      VALUES (${key}, 1, ${LOCKOUT_EPOCH}, ${now})
      ON CONFLICT ("key") DO UPDATE SET
        "failures" = CASE
          WHEN lockout."locked_until" <> ${LOCKOUT_EPOCH}
                AND lockout."locked_until" <= ${now} THEN 1
          WHEN lockout."failures" + 1 >= ${maxFailures} THEN 0
          ELSE lockout."failures" + 1
        END,
        "locked_until" = CASE
          WHEN lockout."locked_until" <> ${LOCKOUT_EPOCH}
                AND lockout."locked_until" <= ${now} THEN ${LOCKOUT_EPOCH}
          WHEN lockout."failures" + 1 >= ${maxFailures} THEN ${lockUntil}
          ELSE lockout."locked_until"
        END,
        "updated_at" = ${now}
    `;
  }

  async clearFailures(key: string): Promise<void> {
    await this.prisma.authFailureLockout.deleteMany({ where: { key } });
  }
}
