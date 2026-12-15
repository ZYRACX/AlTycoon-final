import { Injectable } from "@nestjs/common";
import type { AuditAction, AuditLogQueryInput, AuditLogView, Paginated } from "@tycoon/shared";
import { AUDIT_METADATA_MAX_BYTES } from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { PrismaService } from "../../prisma/prisma.service";
import type { AdminActor, Tx } from "./game.types";

export type AuditEntry = {
  action: AuditAction;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
  reason?: string | null;
};

type AuditRow = {
  id: string;
  administratorId: string;
  adminUsername: string;
  action: AuditAction;
  targetType: string | null;
  targetId: string | null;
  metadata: unknown;
  reason: string | null;
  createdAt: Date;
};

function toAuditView(row: AuditRow): AuditLogView {
  const metadata =
    row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : null;
  return {
    id: row.id,
    administratorId: row.administratorId,
    adminUsername: row.adminUsername,
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    metadata,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  // Writes one audit row inside the caller's transaction, so the change and its
  // log commit together or not at all.
  async record(tx: Tx, actor: AdminActor, entry: AuditEntry): Promise<void> {
    if (entry.metadata) {
      const size = Buffer.byteLength(JSON.stringify(entry.metadata), "utf8");
      if (size > AUDIT_METADATA_MAX_BYTES) {
        throw new AppError("VALIDATION_FAILED", "The audit details are too large.");
      }
    }
    await tx.auditLog.create({
      data: {
        administratorId: actor.id,
        adminUsername: actor.username,
        action: entry.action,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        metadata: entry.metadata ? JSON.parse(JSON.stringify(entry.metadata)) : undefined,
        reason: entry.reason?.trim() || null,
      },
    });
  }

  async list(query: AuditLogQueryInput): Promise<Paginated<AuditLogView>> {
    const where = {
      ...(query.action ? { action: query.action } : {}),
      ...(query.administratorId ? { administratorId: query.administratorId } : {}),
      ...(query.targetId ? { targetId: query.targetId } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: rows.map(toAuditView),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }
}
