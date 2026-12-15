import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import {
  CLEANUP_INTERVAL_MS,
  GUEST_TTL_DAYS,
  SESSION_RETENTION_DAYS,
} from "@tycoon/shared";
import { PrismaService } from "../../prisma/prisma.service";

// Deletes the rows that nothing needs any more (SECURITY_BUGS_REPORT.md L1 and M8):
// - a guest with no session in the last day and no young row,
// - a session that ended more than SESSION_RETENTION_DAYS ago.
//
// One api instance runs this. A restart only delays the next run.
@Injectable()
export class CleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CleanupService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.runOnce().catch((error: unknown) => {
        this.logger.warn(`cleanup failed: ${error instanceof Error ? error.message : "unknown"}`);
      });
    }, CLEANUP_INTERVAL_MS);
    // Do not keep the process awake only for this timer.
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  // Public so a test can run one pass without the timer.
  async runOnce(now: Date = new Date()): Promise<{ guests: number; sessions: number }> {
    const guestCutoff = new Date(now.getTime() - GUEST_TTL_DAYS * 24 * 60 * 60 * 1000);
    const sessionCutoff = new Date(
      now.getTime() - SESSION_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    );

    const sessions = await this.prisma.session.deleteMany({
      where: { expiresAt: { lt: sessionCutoff } },
    });

    const guests = await this.prisma.user.deleteMany({
      where: {
        isGuest: true,
        createdAt: { lt: guestCutoff },
        sessions: { none: { createdAt: { gte: guestCutoff } } },
      },
    });

    if (sessions.count > 0 || guests.count > 0) {
      this.logger.log(`cleanup: ${guests.count} guests, ${sessions.count} sessions`);
    }
    return { guests: guests.count, sessions: sessions.count };
  }
}
