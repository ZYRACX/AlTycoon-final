import type {
  Equipment,
  Item,
  Player,
  PlayerEquipment,
  PlayerStats,
  Transaction,
} from "@prisma/client";
import type {
  EquipmentView,
  InventoryEntryView,
  ItemSource,
  ItemView,
  MiningOperationView,
  PlayerEquipmentView,
  PlayerProfile,
  PlayerStatsView,
  PlayerSummary,
  TransactionView,
} from "@tycoon/shared";

export function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function itemView(item: Item): ItemView {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    category: item.category,
    rarity: item.rarity,
    sellPrice: item.sellPrice,
    buyPrice: item.buyPrice,
    emojiName: item.emojiName,
    stackable: item.stackable,
    maxStack: item.maxStack,
    isActive: item.isActive,
    obtainedFrom: item.obtainedFrom as ItemSource[],
  };
}

export function equipmentView(equipment: Equipment): EquipmentView {
  return {
    id: equipment.id,
    name: equipment.name,
    description: equipment.description,
    price: equipment.price,
    miningMultiplier: equipment.miningMultiplier,
    requiredLevel: equipment.requiredLevel,
    isActive: equipment.isActive,
  };
}

type SummaryRow = Pick<
  Player,
  | "id"
  | "discordId"
  | "username"
  | "displayName"
  | "money"
  | "xp"
  | "level"
  | "bannedAt"
  | "lastActiveAt"
  | "createdAt"
>;

export function playerSummary(row: SummaryRow): PlayerSummary {
  return {
    id: row.id,
    discordId: row.discordId,
    username: row.username,
    displayName: row.displayName,
    money: row.money,
    xp: row.xp,
    level: row.level,
    bannedAt: iso(row.bannedAt),
    lastActiveAt: iso(row.lastActiveAt),
    createdAt: row.createdAt.toISOString(),
  };
}

type ProfileRow = Player & {
  currentEquipment: Equipment | null;
  stats: PlayerStats | null;
};

export function statsView(stats: PlayerStats | null): PlayerStatsView {
  return {
    totalMined: stats?.totalMined ?? 0,
    totalItemsCollected: stats?.totalItemsCollected ?? 0,
    totalMoneyEarned: stats?.totalMoneyEarned ?? 0,
    totalMoneySpent: stats?.totalMoneySpent ?? 0,
  };
}

export function playerProfile(row: ProfileRow, xpToNext: number): PlayerProfile {
  return {
    ...playerSummary(row),
    xpToNext,
    currentEquipmentId: row.currentEquipmentId,
    currentEquipment: row.currentEquipment ? equipmentView(row.currentEquipment) : null,
    banReason: row.banReason,
    updatedAt: row.updatedAt.toISOString(),
    stats: statsView(row.stats),
  };
}

export function inventoryEntryView(
  row: { quantity: number; item: Item },
): InventoryEntryView {
  return {
    itemId: row.item.id,
    name: row.item.name,
    description: row.item.description,
    category: row.item.category,
    rarity: row.item.rarity,
    emojiName: row.item.emojiName,
    quantity: row.quantity,
    sellPrice: row.item.sellPrice,
  };
}

type TransactionRow = Transaction & {
  player?: { discordId: string; username: string | null } | null;
};

export function transactionView(row: TransactionRow): TransactionView {
  return {
    id: row.id,
    playerId: row.playerId,
    playerDiscordId: row.player?.discordId ?? null,
    playerUsername: row.player?.username ?? null,
    type: row.type,
    amount: row.amount,
    balanceAfter: row.balanceAfter,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
  };
}

export function playerEquipmentView(
  row: PlayerEquipment & { equipment: Equipment },
  currentEquipmentId: string | null,
): PlayerEquipmentView {
  return {
    equipment: equipmentView(row.equipment),
    acquiredAt: row.acquiredAt.toISOString(),
    equipped: row.equipmentId === currentEquipmentId,
  };
}

type MiningRow = {
  id: string;
  playerId: string;
  itemId: string;
  quantity: number;
  xp: number;
  createdAt: Date;
  item?: Item | null;
};

export function miningOperationView(row: MiningRow): MiningOperationView {
  return {
    id: row.id,
    playerId: row.playerId,
    itemId: row.itemId,
    itemName: row.item?.name ?? row.itemId,
    emojiName: row.item?.emojiName ?? row.itemId,
    quantity: row.quantity,
    xp: row.xp,
    createdAt: row.createdAt.toISOString(),
  };
}
