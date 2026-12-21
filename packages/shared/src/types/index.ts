import type { ErrorCode } from "../errors";
import type {
  ADMIN_ROLES,
  AUDIT_ACTIONS,
  ITEM_CATEGORIES,
  ITEM_RARITIES,
  ITEM_SOURCES,
  TRANSACTION_TYPES,
} from "../constants";

export type AppErrorBody = {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
};

export type AuthResult = {
  user: UserView;
  accessToken: string;
  expiresIn: number;
};

export type UserView = {
  id: string;
  // null for a guest, who has no login name.
  username: string | null;
  displayName: string;
  isGuest: boolean;
  isAdmin: boolean;
};

// One row of the admin search result.
export type AdminUserSummary = {
  id: string;
  username: string | null;
  displayName: string;
  isGuest: boolean;
  isAdmin: boolean;
  bannedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
};

// One login of a user. The session row is made at login time.
export type AdminSessionView = {
  id: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
};

export type ModerationLogView = {
  id: string;
  action: "BAN" | "UNBAN";
  reason: string | null;
  adminUsername: string;
  createdAt: string;
};

export type AdminUserDetail = {
  user: AdminUserSummary & { banReason: string | null };
  sessions: AdminSessionView[];
  actionCount: number;
  moderation: ModerationLogView[];
};

export type EngineEvent = {
  seq: number;
  type: string;
  data: Record<string, unknown>;
};

export type StateResponse = {
  revision: number;
  latestSeq: number;
  serverTime: string;
  state: Record<string, unknown>;
};

export type StatePatch = {
  revision: number;
  seq: number;
  events: EngineEvent[];
  state: Record<string, unknown>;
};

export type StateFull = {
  revision: number;
  seq: number;
  state: Record<string, unknown>;
};

export type ActionCommand = {
  actionId: string;
  type: string;
  payload: Record<string, unknown>;
  expectedRevision: number;
};

export type ActionResponse = {
  actionId: string;
  revision: number;
  latestSeq: number;
  state: Record<string, unknown>;
  events: EngineEvent[];
};

export type EventsResponse = {
  events: (EngineEvent & { at: string })[];
  totalEvents?: number;
  latestSeq: number;
  hasMore: boolean;
};

export type SocketReady = {
  userId: string;
  latestSeq: number;
};

// --- AlTycoon game and admin contracts ---

export type AdminRole = (typeof ADMIN_ROLES)[number];
export type AdminActorView = {
  id: string;
  username: string;
  role: AdminRole;
};
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];
export type ItemSource = (typeof ITEM_SOURCES)[number];
export type ItemRarity = (typeof ITEM_RARITIES)[number];
export type TransactionType = (typeof TRANSACTION_TYPES)[number];
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type ItemView = {
  id: string;
  name: string;
  description: string;
  category: ItemCategory;
  rarity: ItemRarity;
  sellPrice: number;
  buyPrice: number;
  emojiName: string;
  stackable: boolean;
  maxStack: number;
  isActive: boolean;
  obtainedFrom: ItemSource[];
};

export type EquipmentView = {
  id: string;
  name: string;
  description: string;
  price: number;
  miningMultiplier: number;
  requiredLevel: number;
  isActive: boolean;
};

export type EquipmentPurchaseResult = {
  equipment: EquipmentView;
  money: number;
  equipped: boolean;
};

export type PlayerStatsView = {
  totalMined: number;
  totalItemsCollected: number;
  totalMoneyEarned: number;
  totalMoneySpent: number;
};

export type PlayerProfile = {
  id: string;
  discordId: string;
  username: string | null;
  displayName: string;
  money: number;
  xp: number;
  level: number;
  xpToNext: number;
  currentEquipmentId: string | null;
  currentEquipment: EquipmentView | null;
  bannedAt: string | null;
  banReason: string | null;
  lastActiveAt: string | null;
  createdAt: string;
  updatedAt: string;
  stats: PlayerStatsView;
};

export type PlayerSummary = {
  id: string;
  discordId: string;
  username: string | null;
  displayName: string;
  money: number;
  xp: number;
  level: number;
  bannedAt: string | null;
  lastActiveAt: string | null;
  createdAt: string;
};

export type InventoryEntryView = {
  itemId: string;
  name: string;
  description: string;
  category: ItemCategory;
  rarity: ItemRarity;
  emojiName: string;
  quantity: number;
  sellPrice: number;
};

export type InventoryView = {
  entries: InventoryEntryView[];
  totalQuantity: number;
  capacity: number;
};

export type InventoryUpgradeResult = {
  capacity: number;
  previousCapacity: number;
  moneySpent: number;
  itemId: string | null;
  itemName: string | null;
  itemQuantity: number;
  nextUpgrade: { capacityIncrease: number; moneyCost: number; itemId: string; itemName: string; itemQuantity: number } | null;
};

export type TransactionView = {
  id: string;
  playerId: string;
  playerDiscordId: string | null;
  playerUsername: string | null;
  type: TransactionType;
  amount: number;
  balanceAfter: number;
  description: string;
  createdAt: string;
};

export type PlayerEquipmentView = {
  equipment: EquipmentView;
  acquiredAt: string;
  equipped: boolean;
};

export type PlayerDetail = {
  player: PlayerProfile;
  inventory: InventoryView;
  equipment: PlayerEquipmentView[];
  transactions: TransactionView[];
  recentMining: MiningOperationView[];
  activity: {
    total: number;
    summary: PlayerActivitySummary;
  };
};

export type MiningOperationView = {
  id: string;
  playerId: string;
  itemId: string;
  itemName: string;
  emojiName: string;
  quantity: number;
  xp: number;
  createdAt: string;
};

export type PlayerActivityItemView = {
  itemId: string;
  itemName: string;
  emojiName: string;
  quantity: number;
};

export type PlayerActivityView = {
  id: string;
  action: "MINING" | "EXPLORATION";
  items: PlayerActivityItemView[];
  xp: number;
  createdAt: string;
};

export type PlayerActivityQuery = { action?: "MINING" | "EXPLORATION"; page: number; pageSize: number };

export type SystemAnalysisItemRow = {
  itemId: string;
  itemName: string;
  emojiName: string;
  quantity: number;
  actions: number;
};

export type SystemAnalysisSummary = {
  totalActions: number;
  players: number;
  itemsCollected: number;
  xpEarned: number;
  byItem: SystemAnalysisItemRow[];
};

export type SystemAnalysisEntry = PlayerActivityView & {
  playerId: string;
  playerName: string;
};

export type SystemAnalysisView = Paginated<SystemAnalysisEntry> & {
  action: "MINING" | "EXPLORATION";
  summary: SystemAnalysisSummary;
};

export type PlayerActivitySummary = {
  miningActions: number;
  explorationActions: number;
  itemsCollected: number;
  xpEarned: number;
  byItem: Array<{ itemId: string; itemName: string; emojiName: string; quantity: number; actions: number }>;
};

export type MiningResult = {
  mineId: string;
  mineName: string;
  items: Array<{ item: ItemView; quantity: number }>;
  quantity: number;
  // Swings that hit an ore harder than the equipped pickaxe can break.
  failedSwings: number;
  xpGained: number;
  xp: number;
  level: number;
  leveledUp: boolean;
  xpToNext: number;
  cooldownExpiresAt: string;
  totalMined: number;
};

export type ExplorationResult = {
  items: Array<{ item: ItemView; quantity: number }>;
  quantity: number;
  xpGained: number;
  xp: number;
  level: number;
  leveledUp: boolean;
  xpToNext: number;
  cooldownExpiresAt: string;
};

export type SellLineView = {
  itemId: string;
  name: string;
  quantity: number;
  amount: number;
};

export type SellResultView = {
  sold: SellLineView[];
  totalQuantity: number;
  amount: number;
  balanceAfter: number;
};

// Contracts between the separate Discord bot app and the API.
export type BotStartResult = {
  profile: PlayerProfile;
  created: boolean;
};

export type BotShopView = {
  enabled: boolean;
  equipment: EquipmentView[];
};

export type BotLeaderboardResult = {
  players: PlayerSummary[];
};

export type DiscordEmojiRecord = {
  id: string;
  name: string;
  animated: boolean;
};

export type BotErrorRecord = {
  at: string;
  context: string;
  message: string;
};

export type BotStatusReport = {
  connected: boolean;
  botUsername: string | null;
  applicationId: string | null;
  commandsRegistered: number;
  lastConnectedAt: string | null;
  lastEmojiRefreshAt: string | null;
  emojis: DiscordEmojiRecord[];
  recentErrors: BotErrorRecord[];
};

export type BotStatusAck = {
  refreshEmojis: boolean;
};

export type ManufacturingRecipeView = {
  id: string;
  inputItemId: string;
  inputItemName: string;
  outputItemId: string;
  outputItemName: string;
  inputQuantity: number;
  outputQuantity: number;
  durationSeconds: number;
  byproductItemId: string | null;
  byproductItemName: string | null;
  byproductChancePercent: number;
  byproductQuantity: number;
  isActive: boolean;
};

export type ManufacturingConfigView = {
  recipes: ManufacturingRecipeView[];
};

export type ManufacturingJobView = {
  recipeId: string;
  batches: number;
  startedAt: string;
  readyAt: string;
  ready: boolean;
  remainingSeconds: number;
  inputItemId: string;
  inputItemName: string;
  inputQuantity: number;
  outputItemId: string;
  outputItemName: string;
  outputQuantity: number;
  byproductItemId: string | null;
  byproductItemName: string | null;
  byproductChancePercent: number;
  byproductQuantity: number;
};

export type ManufacturingStatusView = {
  config: ManufacturingConfigView;
  job: ManufacturingJobView | null;
};

export type ManufacturingItemGrant = {
  item: ItemView;
  quantity: number;
};

export type ManufacturingCollectResult = {
  output: ManufacturingItemGrant;
  byproduct: ManufacturingItemGrant | null;
  collectedAt: string;
};

export type SystemConfigItem = {
  id: string;
  name: string;
  rarity: ItemRarity;
  emojiName: string;
  isActive: boolean;
  obtainedFrom: ItemSource[];
};

// One ore deposit in a mine. `hardness` is the minimum pickaxe power needed to
// break it. A successful swing gives between `yieldMin` and `yieldMax` units.
export type MineDepositView = {
  itemId: string;
  itemName: string;
  emojiName: string;
  weight: number;
  hardness: number;
  yieldMin: number;
  yieldMax: number;
};

// One mine. Today there is one active mine; the type and the table support more.
export type MineView = {
  id: string;
  name: string;
  description: string;
  depth: number;
  cooldownSeconds: number;
  xpPerRoll: number;
  isActive: boolean;
  sortOrder: number;
  deposits: MineDepositView[];
};

export type MiningConfigView = {
  mineId: string;
  mineName: string;
  depth: number;
  cooldownSeconds: number;
  miningXp: number;
  weights: Record<string, number>;
  deposits: MineDepositView[];
  items: SystemConfigItem[];
};

export type MiningStatistics = {
  totalOperations: number;
  totalItemsCollected: number;
  resources: {
    itemId: string;
    name: string;
    rarity: ItemRarity;
    emojiName: string;
    quantity: number;
    operations: number;
  }[];
  recent: MiningOperationView[];
};

export type ExplorationConfigView = {
  cooldownSeconds: number;
  explorationXp: number;
  weights: Record<string, number>;
  items: SystemConfigItem[];
};

export type GameSettingsView = {
  startingMoney: number;
  miningCooldownSeconds: number;
  miningXp: number;
  xpPerLevelBase: number;
  inventoryCapacity: number;
  sellMultiplier: number;
  shopEnabled: boolean;
};

export type EconomyOverview = {
  totalMoneySupply: number;
  moneyGenerated: number;
  moneyRemoved: number;
  totalPlayerWealth: number;
  averageBalance: number;
  highestBalance: number;
  transactionCount: number;
  recentTransactions: TransactionView[];
};

export type EconomyStatistics = {
  byType: { type: TransactionType; count: number; total: number }[];
  daily: { date: string; count: number; volume: number }[];
};

export type AuditLogView = {
  id: string;
  administratorId: string;
  adminUsername: string;
  action: AuditAction;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  reason: string | null;
  createdAt: string;
};

export type InventoryAdminRow = {
  id: string;
  playerId: string;
  discordId: string;
  username: string | null;
  itemId: string;
  itemName: string;
  emojiName: string;
  category: ItemCategory;
  rarity: ItemRarity;
  quantity: number;
  updatedAt: string;
};

export type DashboardOverview = {
  totalPlayers: number;
  activePlayers: number;
  totalMoneyInCirculation: number;
  totalItemsInCirculation: number;
  totalMiningOperations: number;
  totalTransactions: number;
  recentRegistrations: PlayerSummary[];
  recentTransactions: TransactionView[];
  systemHealth: {
    database: "up" | "down";
    discordConnected: boolean;
  };
};

export type AnalyticsPoint = {
  date: string;
  count: number;
};

export type AnalyticsResponse = {
  days: number;
  registrations: AnalyticsPoint[];
  activePlayers: AnalyticsPoint[];
  miningActivity: AnalyticsPoint[];
  transactionVolume: { date: string; count: number; volume: number }[];
  moneyCirculation: { date: string; netFlow: number; transactions: number }[];
  itemDistribution: {
    itemId: string;
    name: string;
    rarity: ItemRarity;
    emojiName: string;
    quantity: number;
  }[];
};

export type DiscordCommandView = {
  name: string;
  description: string;
};

export type DiscordEmojiView = {
  emojiName: string;
  emojiId: string | null;
  animated: boolean;
  available: boolean;
  mappedItem: string | null;
  fallback: string;
};

export type DiscordStatusView = {
  tokenConfigured: boolean;
  connected: boolean;
  botUsername: string | null;
  applicationId: string | null;
  commandsRegistered: number;
  emojiCount: number;
  missingEmojis: string[];
  lastConnectedAt: string | null;
  lastEmojiRefreshAt: string | null;
  recentErrors: { at: string; context: string; message: string }[];
};
