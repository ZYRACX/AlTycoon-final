import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  DEFAULT_SYSTEM_ITEM_WEIGHT,
  MAX_MINE_DEPOSITS,
  MINE_DEPOSIT_HARDNESS_DEFAULT,
  MINE_DEPOSIT_YIELD_MAX_DEFAULT,
  MINE_DEPOSIT_YIELD_MIN_DEFAULT,
  type ItemSource,
  type MineCreateInput,
  type MineDepositInput,
  type MineDepositView,
  type MineUpdateInput,
  type MineView,
} from "@tycoon/shared";
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import { AuditService } from "../audit.service";
import { type AdminActor, isUniqueViolation } from "../game.types";

// Data used by one mining action. The mine owns its cooldown, XP and ore list.
export type ResolvedMine = MineRow;

type DbClient = Prisma.TransactionClient | PrismaService;

export const MINE_INCLUDE = {
  deposits: {
    include: { item: true },
    orderBy: [{ weight: "desc" }, { itemId: "asc" }],
  },
} satisfies Prisma.MineInclude;

export type MineRow = Prisma.MineGetPayload<{ include: typeof MINE_INCLUDE }>;

export function depositView(row: MineRow["deposits"][number]): MineDepositView {
  return {
    itemId: row.itemId,
    itemName: row.item?.name ?? row.itemId,
    emojiName: row.item?.emojiName ?? row.itemId,
    weight: row.weight,
    hardness: row.hardness,
    yieldMin: row.yieldMin,
    yieldMax: row.yieldMax,
  };
}

export function mineView(row: MineRow): MineView {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    depth: row.depth,
    cooldownSeconds: row.cooldownSeconds,
    xpPerRoll: row.xpPerRoll,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    deposits: row.deposits.map(depositView),
  };
}

// Mines and their ore deposits. Today the game uses one active mine
// (`starter_mine`). Every method takes the mine id so the multi-mine plan in
// docs/mining-system.md can use the same code without a rewrite.
@Injectable()
export class MineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // The default mine is the first active mine in sort order.
  async defaultMine(client: DbClient = this.prisma): Promise<MineRow | null> {
    return client.mine.findFirst({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      include: MINE_INCLUDE,
    });
  }

  // Resolve the mine for one action. Without an id, the default mine is used.
  async resolveActiveMine(mineId?: string, client: DbClient = this.prisma): Promise<ResolvedMine> {
    const mine = await client.mine.findFirst({
      where: mineId ? { id: mineId, isActive: true } : { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      include: MINE_INCLUDE,
    });
    if (!mine) throw new AppError("NOT_FOUND", mineId ? "There is no active mine with this id." : "There is no active mine.");
    return mine;
  }

  // The mine edited by the mining configuration page. An explicit id wins;
  // otherwise the first active mine, then any mine, is used.
  async resolveConfigMine(mineId?: string, client: DbClient = this.prisma): Promise<MineRow> {
    if (mineId) {
      const row = await client.mine.findUnique({ where: { id: mineId }, include: MINE_INCLUDE });
      if (!row) throw new AppError("NOT_FOUND", "There is no mine with this id.");
      return row;
    }
    const active = await this.defaultMine(client);
    if (active) return active;
    const any = await client.mine.findFirst({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      include: MINE_INCLUDE,
    });
    if (!any) throw new AppError("NOT_FOUND", "There is no mine yet.");
    return any;
  }

  async listMines(): Promise<MineView[]> {
    const rows = await this.prisma.mine.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      include: MINE_INCLUDE,
    });
    return rows.map(mineView);
  }

  async getMine(id: string): Promise<MineView> {
    const row = await this.prisma.mine.findUnique({ where: { id }, include: MINE_INCLUDE });
    if (!row) throw new AppError("NOT_FOUND", "There is no mine with this id.");
    return mineView(row);
  }

  async createMine(input: MineCreateInput, actor: AdminActor): Promise<MineView> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const deposits = await this.validDepositsTx(tx, input.deposits ?? []);
        const row = await tx.mine.create({
          data: {
            id: input.id,
            name: input.name,
            description: input.description,
            depth: input.depth,
            cooldownSeconds: input.cooldownSeconds,
            xpPerRoll: input.xpPerRoll,
            isActive: input.isActive,
            sortOrder: input.sortOrder,
            deposits: {
              create: deposits.map((deposit) => ({
                itemId: deposit.itemId,
                weight: deposit.weight,
                hardness: deposit.hardness,
                yieldMin: deposit.yieldMin,
                yieldMax: deposit.yieldMax,
              })),
            },
          },
          include: MINE_INCLUDE,
        });
        if (row.isActive) await this.syncMiningSourceTx(tx);
        await this.audit.record(tx, actor, {
          action: "MINE_CREATE",
          targetType: "mine",
          targetId: row.id,
          metadata: { after: mineView(row) },
          reason: input.reason ?? null,
        });
        return row;
      });
      return mineView(created);
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError("ITEM_EXISTS", "A mine with that id exists.");
      throw error;
    }
  }

  async updateMine(id: string, input: MineUpdateInput, actor: AdminActor): Promise<MineView> {
    const before = await this.prisma.mine.findUnique({ where: { id }, include: MINE_INCLUDE });
    if (!before) throw new AppError("NOT_FOUND", "There is no mine with this id.");

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.MineUpdateInput = {};
      if (input.name !== undefined) data.name = input.name;
      if (input.description !== undefined) data.description = input.description;
      if (input.depth !== undefined) data.depth = input.depth;
      if (input.cooldownSeconds !== undefined) data.cooldownSeconds = input.cooldownSeconds;
      if (input.xpPerRoll !== undefined) data.xpPerRoll = input.xpPerRoll;
      if (input.isActive !== undefined) data.isActive = input.isActive;
      if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;

      if (input.isActive === false && before.isActive) {
        const others = await tx.mine.count({ where: { isActive: true, id: { not: id } } });
        if (others === 0) {
          throw new AppError("ACTION_NOT_ALLOWED", "The last active mine cannot be disabled.");
        }
      }

      let deposits: MineDepositInput[] | null = null;
      if (input.deposits !== undefined) {
        deposits = await this.validDepositsTx(tx, input.deposits);
      }
      await tx.mine.update({ where: { id }, data });
      if (deposits !== null) {
        await tx.mineDeposit.deleteMany({ where: { mineId: id } });
        for (const deposit of deposits) {
          await tx.mineDeposit.create({
            data: {
              mineId: id,
              itemId: deposit.itemId,
              weight: deposit.weight,
              hardness: deposit.hardness,
              yieldMin: deposit.yieldMin,
              yieldMax: deposit.yieldMax,
            },
          });
        }
      }
      await this.syncMiningSourceTx(tx);
      const row = await tx.mine.findUniqueOrThrow({ where: { id }, include: MINE_INCLUDE });
      await this.audit.record(tx, actor, {
        action: "MINE_UPDATE",
        targetType: "mine",
        targetId: id,
        metadata: {
          before: mineView(before),
          after: mineView(row),
          changed: Object.keys(input).filter((key) => key !== "reason"),
        },
        reason: input.reason ?? null,
      });
      return row;
    });
    return mineView(updated);
  }

  async disableMine(id: string, actor: AdminActor, reason?: string): Promise<MineView> {
    const before = await this.prisma.mine.findUnique({ where: { id }, include: MINE_INCLUDE });
    if (!before) throw new AppError("NOT_FOUND", "There is no mine with this id.");
    if (!before.isActive) return mineView(before);

    const updated = await this.prisma.$transaction(async (tx) => {
      const others = await tx.mine.count({ where: { isActive: true, id: { not: id } } });
      if (others === 0) {
        throw new AppError("ACTION_NOT_ALLOWED", "The last active mine cannot be disabled.");
      }
      await tx.mine.update({ where: { id }, data: { isActive: false } });
      await this.syncMiningSourceTx(tx);
      const row = await tx.mine.findUniqueOrThrow({ where: { id }, include: MINE_INCLUDE });
      await this.audit.record(tx, actor, {
        action: "MINE_DISABLE",
        targetType: "mine",
        targetId: id,
        metadata: { before: mineView(before), after: mineView(row) },
        reason: reason ?? null,
      });
      return row;
    });
    return mineView(updated);
  }

  // Keeps Item.obtainedFrom in sync with the active mines. An item has the
  // MINING source when at least one active mine has a deposit of that item.
  async syncMiningSourceTx(tx: Prisma.TransactionClient): Promise<void> {
    const deposits = await tx.mineDeposit.findMany({
      where: { mine: { isActive: true }, weight: { gt: 0 } },
      select: { itemId: true },
    });
    const miningItems = new Set(deposits.map((deposit) => deposit.itemId));
    const items = await tx.item.findMany({ select: { id: true, obtainedFrom: true } });
    for (const item of items) {
      const shouldHave = miningItems.has(item.id);
      const has = item.obtainedFrom.includes("MINING");
      if (shouldHave === has) continue;
      const next: ItemSource[] = shouldHave
        ? [...item.obtainedFrom, "MINING"]
        : item.obtainedFrom.filter((value) => value !== "MINING");
      await tx.item.update({ where: { id: item.id }, data: { obtainedFrom: next } });
    }
  }

  // Called when the Items page changes the MINING source of one item. Adds a
  // default deposit to the default mine or removes the item from all mines.
  async syncItemMiningDepositTx(
    tx: Prisma.TransactionClient,
    itemId: string,
    hasMining: boolean,
  ): Promise<void> {
    if (!hasMining) {
      await tx.mineDeposit.deleteMany({ where: { itemId } });
      return;
    }
    const mine = await tx.mine.findFirst({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    if (!mine) return;
    const existing = await tx.mineDeposit.findUnique({
      where: { mineId_itemId: { mineId: mine.id, itemId } },
    });
    if (existing && existing.weight > 0) return;
    const count = await tx.mineDeposit.count({ where: { mineId: mine.id, weight: { gt: 0 } } });
    if (count >= MAX_MINE_DEPOSITS) {
      throw new AppError(
        "VALIDATION_FAILED",
        `At most ${MAX_MINE_DEPOSITS} items can be added to a mine.`,
      );
    }
    if (existing) {
      await tx.mineDeposit.update({ where: { id: existing.id }, data: { weight: DEFAULT_SYSTEM_ITEM_WEIGHT } });
      return;
    }
    await tx.mineDeposit.create({
      data: {
        mineId: mine.id,
        itemId,
        weight: DEFAULT_SYSTEM_ITEM_WEIGHT,
        hardness: MINE_DEPOSIT_HARDNESS_DEFAULT,
        yieldMin: MINE_DEPOSIT_YIELD_MIN_DEFAULT,
        yieldMax: MINE_DEPOSIT_YIELD_MAX_DEFAULT,
      },
    });
  }

  private async validDepositsTx(
    tx: Prisma.TransactionClient,
    deposits: MineDepositInput[],
  ): Promise<MineDepositInput[]> {
    const usable = deposits.filter((deposit) => deposit.weight > 0);
    if (usable.length > MAX_MINE_DEPOSITS) {
      throw new AppError("VALIDATION_FAILED", `At most ${MAX_MINE_DEPOSITS} deposits are allowed.`);
    }
    if (usable.length === 0) return [];
    const ids = usable.map((deposit) => deposit.itemId);
    const found = await tx.item.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const known = new Set(found.map((item) => item.id));
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length > 0) {
      throw new AppError("VALIDATION_FAILED", `Unknown item id: ${unknown.join(", ")}.`);
    }
    return usable;
  }
}
