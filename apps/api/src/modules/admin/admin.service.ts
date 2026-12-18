import { Injectable } from "@nestjs/common";
import {
  ADMIN_SESSION_LIST,
  type AdminSessionView,
  type AdminUserDetail,
  type AdminUserSummary,
  type ModerationLogView,
} from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { PrismaService } from "../../prisma/prisma.service";

// Search, look at one user, ban and unban. Contract: docs/api.md §12.

const SUMMARY_SELECT = {
  id: true,
  username: true,
  displayName: true,
  isGuest: true,
  isAdmin: true,
  bannedAt: true,
  lastLoginAt: true,
  createdAt: true,
} as const;

type SummaryRow = {
  id: string;
  username: string | null;
  displayName: string;
  isGuest: boolean;
  isAdmin: boolean;
  bannedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
};

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function toSummary(row: SummaryRow): AdminUserSummary {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    isGuest: row.isGuest,
    isAdmin: row.isAdmin,
    bannedAt: iso(row.bannedAt),
    lastLoginAt: iso(row.lastLoginAt),
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // A part of the username is enough. Case does not matter.
  async search(query: string, limit: number): Promise<AdminUserSummary[]> {
    const rows = await this.prisma.user.findMany({
      where: { username: { contains: query, mode: "insensitive" } },
      orderBy: [{ lastLoginAt: "desc" }, { createdAt: "desc" }],
      take: limit,
      select: SUMMARY_SELECT,
    });
    return rows.map(toSummary);
  }

  async detail(userId: string): Promise<AdminUserDetail> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { ...SUMMARY_SELECT, banReason: true },
    });
    if (!row) throw new AppError("NOT_FOUND", "There is no user with this id.");

    const [sessions, actionCount, moderation] = await Promise.all([
      this.prisma.session.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: ADMIN_SESSION_LIST,
        select: { id: true, createdAt: true, expiresAt: true, revokedAt: true },
      }),
      this.prisma.actionLog.count({ where: { userId } }),
      this.prisma.moderationLog.findMany({
        where: { targetUserId: userId },
        orderBy: { createdAt: "desc" },
        take: ADMIN_SESSION_LIST,
        select: {
          id: true,
          action: true,
          reason: true,
          adminUsername: true,
          createdAt: true,
        },
      }),
    ]);

    const sessionViews: AdminSessionView[] = sessions.map((session) => ({
      id: session.id,
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      revokedAt: iso(session.revokedAt),
    }));

    const moderationViews: ModerationLogView[] = moderation.map((entry) => ({
      id: entry.id,
      action: entry.action,
      reason: entry.reason,
      adminUsername: entry.adminUsername,
      createdAt: entry.createdAt.toISOString(),
    }));

    return {
      user: { ...toSummary(row), banReason: row.banReason },
      sessions: sessionViews,
      actionCount,
      moderation: moderationViews,
    };
  }

  async ban(adminId: string, userId: string, reason?: string): Promise<AdminUserDetail> {
    if (adminId === userId) throw new AppError("NOT_ALLOWED", "You cannot ban your own account.");

    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isAdmin: true, bannedAt: true },
    });
    if (!target) throw new AppError("NOT_FOUND", "There is no user with this id.");
    if (target.isAdmin) throw new AppError("NOT_ALLOWED", "An admin account cannot be banned.");
    if (target.bannedAt) return this.detail(userId);

    const adminUsername = await this.adminName(adminId);
    const now = new Date();
    const trimmed = reason?.trim();
    const banReason = trimmed ? trimmed : null;

    await this.prisma.$transaction(async (tx) => {
      // Serialize with refresh so a refresh cannot create a session after the
      // ban revocation. Refresh locks this same user row.
      await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId}::uuid FOR UPDATE`;
      const locked = await tx.user.findUnique({
        where: { id: userId },
        select: { isAdmin: true, bannedAt: true },
      });
      if (!locked) throw new AppError("NOT_FOUND", "There is no user with this id.");
      if (locked.isAdmin) throw new AppError("NOT_ALLOWED", "An admin account cannot be banned.");
      if (locked.bannedAt) return;

      await tx.user.update({
        where: { id: userId },
        data: { bannedAt: now, banReason },
      });
      // Every open session stops at once. A new login is refused while banned.
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.moderationLog.create({
        data: {
          adminId,
          adminUsername,
          targetUserId: userId,
          action: "BAN",
          reason: banReason,
        },
      });
    });

    return this.detail(userId);
  }

  async unban(adminId: string, userId: string): Promise<AdminUserDetail> {
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { bannedAt: true },
    });
    if (!target) throw new AppError("NOT_FOUND", "There is no user with this id.");
    if (!target.bannedAt) return this.detail(userId);

    const adminUsername = await this.adminName(adminId);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { bannedAt: null, banReason: null },
      }),
      this.prisma.moderationLog.create({
        data: { adminId, adminUsername, targetUserId: userId, action: "UNBAN" },
      }),
    ]);

    return this.detail(userId);
  }

  private async adminName(adminId: string): Promise<string> {
    const admin = await this.prisma.user.findUnique({
      where: { id: adminId },
      select: { username: true, displayName: true },
    });
    return admin?.username ?? admin?.displayName ?? "admin";
  }
}
