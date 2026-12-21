// One source of truth for every limit and name.
// Mirror of docs/constants.md. Do not add a number in app code.

export const WEB_PORT = 5173;
export const API_PORT = 3000;
export const API_PREFIX = "/api/v1";
export const DEV_WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`;

export const SOCKET_PATH = "/socket.io";
export const SOCKET_NAMESPACE = "/game";
export const SOCKET_ROOM_PREFIX = "user:";
export const SOCKET_CLOSE_UNAUTHENTICATED = 4401;
export const SOCKET_RECONNECT_TRIES = 5;
export const SOCKET_RECONNECT_DELAY_MS = 1_000;
export const SOCKET_PING_MS = 25_000;

export const STATE_REVISION_START = 0;
export const ACTION_ID_TTL_HOURS = 24;
export const ACTION_TIMEOUT_MS = 5_000;
export const MAX_PENDING_ACTIONS = 3;
export const ACTION_RATE_PER_S = 5;
export const ACTION_RATE_BURST = 20;
export const EVENTS_PAGE_SIZE = 50;
export const EVENTS_PAGE_SIZE_MAX = 200;

export const PAGE_SIZE = 20;
export const PAGE_SIZE_MAX = 100;
export const JSON_BODY_LIMIT = "16kb";
export const REQUEST_TIMEOUT_MS = 10_000;
export const HEALTH_TIMEOUT_MS = 2_000;

export const ACCESS_TOKEN_TTL_S = 900;
export const REFRESH_TOKEN_TTL_S = 604_800;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 24;
export const GUEST_TTL_DAYS = 30;
// scrypt from node:crypto. No native module, so it works on Windows as is.
// N is the OWASP minimum for scrypt, r=8. maxmem must hold 128*N*r bytes.
export const SCRYPT_PARAMS = {
  N: 131_072,
  r: 8,
  p: 1,
  keyLen: 64,
  saltBytes: 16,
  maxmem: 268_435_456,
} as const;

// Auth hardening. See SECURITY_BUGS_REPORT.md H1, M1 and L1.
export const AUTH_RATE_PER_MIN = 10;
export const LOGIN_MAX_FAILURES = 10;
export const LOGIN_LOCKOUT_S = 900;
export const SESSION_ABSOLUTE_TTL_S = 2_592_000; // 30 days
export const SESSION_RETENTION_DAYS = 30;
export const CLEANUP_INTERVAL_MS = 3_600_000; // one hour

// Admin panel. The admin flag is set in the database, not through the api.
export const ADMIN_SEARCH_MIN = 1;
export const ADMIN_SEARCH_MAX = 24;
export const ADMIN_SEARCH_LIMIT = 20;
export const ADMIN_SESSION_LIST = 20;
export const BAN_REASON_MAX = 200;

// Admin roles. `user.is_admin` stays the gate; `admin_role` narrows the rights.
export const ADMIN_ROLES = ["OWNER", "ADMINISTRATOR", "MODERATOR", "VIEWER"] as const;
export const ADMIN_REASON_MAX = 500;
export const ADMIN_PLAYER_QUERY_MAX = 64;
export const AUDIT_LOG_PAGE_SIZE = 25;
export const AUDIT_METADATA_MAX_BYTES = 4_000;

// Game foundation. Values from the AlTycoon specification.
export const STARTING_MONEY = 100;
export const STARTING_LEVEL = 1;
export const STARTING_XP = 0;
export const MINING_COOLDOWN_S = 30;
export const MINING_XP = 10;
export const MINING_ROLLS = 10;
export const XP_PER_LEVEL_BASE = 100;
export const INVENTORY_CAPACITY = 100;
export const INVENTORY_CAPACITY_UPGRADES = [
  { capacityIncrease: 50, moneyCost: 500, itemId: "scrap_metal", itemName: "Scrap Metal", itemQuantity: 25 },
  { capacityIncrease: 50, moneyCost: 1_500, itemId: "iron_ore", itemName: "Iron Ore", itemQuantity: 25 },
  { capacityIncrease: 100, moneyCost: 5_000, itemId: "copper_bar", itemName: "Copper Bar", itemQuantity: 20 },
] as const;
export const SELL_MULTIPLIER = 1;
export const DEFAULT_EQUIPMENT_ID = "wooden_pickaxe";
export const MAX_ITEM_QUANTITY = 1_000_000;
export const ITEM_ID_MIN = 2;
export const ITEM_ID_MAX = 32;
export const ITEM_NAME_MAX = 80;
export const ITEM_DESCRIPTION_MAX = 500;
export const ITEM_EMOJI_NAME_MAX = 64;
export const ITEM_MAX_STACK_MAX = 1_000_000;
export const ITEM_PRICE_MAX = 1_000_000_000;
// PostgreSQL Int column maximum. Balances, transaction amounts and sale totals
// must stay inside this limit.
export const MAX_MONEY = 2_147_483_647;
export const EQUIPMENT_MULTIPLIER_MIN = 0.1;
export const EQUIPMENT_MULTIPLIER_MAX = 100;
export const EQUIPMENT_LEVEL_MAX = 10_000;
export const LEADERBOARD_SIZE = 10;
export const PLAYER_ACTIVE_WINDOW_DAYS = 7;
export const ANALYTICS_DAYS = 14;
export const MAX_MINING_WEIGHTS = 100;
export const MAX_MINE_DEPOSITS = 100;
export const MINE_ID_MAX = 32;
export const MINE_NAME_MAX = 80;
export const MINE_DESCRIPTION_MAX = 500;
export const MINE_DEPTH_MIN = 1;
export const MINE_DEPTH_MAX = 1_000;
export const MINE_SORT_ORDER_MAX = 10_000;
export const MINE_WEIGHT_MAX = 1_000_000;
export const MINE_HARDNESS_MIN = EQUIPMENT_MULTIPLIER_MIN;
export const MINE_HARDNESS_MAX = EQUIPMENT_MULTIPLIER_MAX;
export const MINE_DEPOSIT_WEIGHT_DEFAULT = 10;
export const MINE_DEPOSIT_HARDNESS_DEFAULT = 1;
export const MINE_DEPOSIT_YIELD_MIN_DEFAULT = 1;
export const MINE_DEPOSIT_YIELD_MAX_DEFAULT = 1;

export const ITEM_CATEGORIES = ["RESOURCE", "MATERIAL", "TOOL", "MISC"] as const;
// The systems that can give an item to a player. An item can belong to both.
export const ITEM_SOURCES = ["MINING", "EXPLORATION"] as const;
export const ITEM_RARITIES = ["COMMON", "UNCOMMON", "RARE", "VERY_RARE", "LEGENDARY"] as const;
export const TRANSACTION_TYPES = [
  "REGISTRATION",
  "SELL",
  "PURCHASE",
  "ADMIN_ADJUSTMENT",
] as const;
export const AUDIT_ACTIONS = [
  "BALANCE_ADJUSTMENT",
  "ITEM_GRANT",
  "ITEM_REMOVE",
  "ITEM_CREATE",
  "ITEM_UPDATE",
  "ITEM_DISABLE",
  "PLAYER_RESTRICT",
  "PLAYER_UNRESTRICT",
  "PLAYER_UPDATE",
  "EQUIPMENT_CREATE",
  "EQUIPMENT_UPDATE",
  "EQUIPMENT_DISABLE",
  "CONFIG_UPDATE",
  "ADMIN_ACCOUNT_CHANGE",
  "MANUFACTURING_JOB_CANCEL",
  "MINE_CREATE",
  "MINE_UPDATE",
  "MINE_DISABLE",
] as const;

export const GAME_SETTING_KEYS = {
  startingMoney: "starting_money",
  miningCooldownSeconds: "mining_cooldown_seconds",
  miningXp: "mining_xp",
  xpPerLevelBase: "xp_per_level_base",
  inventoryCapacity: "inventory_capacity",
  sellMultiplier: "sell_multiplier",
  shopEnabled: "shop_enabled",
} as const;


// Exploration: 10 weighted rolls for scrap items, with its own cooldown.
export const EXPLORATION_COOLDOWN_S = 60;
export const EXPLORATION_XP = 10;
export const EXPLORATION_ROLLS = 10;
export const EXPLORATION_WEIGHTS_KEY = "exploration_weights";
export const DEFAULT_EXPLORATION_WEIGHTS: Record<string, number> = {
  stone: 20,
  scrap_metal: 50,
  shattered_glass: 30,
  broken_bulb: 20,
};
// Weight that a system gets when an item is added to it from the Items page.
export const DEFAULT_SYSTEM_ITEM_WEIGHT = 10;

// Manufacturing: a list of recipes. Each recipe turns one input item into one
// output item after a set time, with a chance of a byproduct.
export const MANUFACTURING_CONFIG_KEY = "manufacturing_config";
export const MANUFACTURING_RECIPES_MAX = 50;
export const MANUFACTURING_DEFAULT_RECIPES = [
  {
    id: "pure_iron",
    inputItemId: "iron_ore",
    outputItemId: "iron_bar",
    inputQuantity: 1,
    outputQuantity: 1,
    durationSeconds: 60,
    byproductItemId: "coal",
    byproductChancePercent: 25,
    byproductQuantity: 1,
    isActive: true,
  },
  {
    id: "pure_copper",
    inputItemId: "copper_ore",
    outputItemId: "copper_bar",
    inputQuantity: 1,
    outputQuantity: 1,
    durationSeconds: 90,
    byproductItemId: "coal",
    byproductChancePercent: 20,
    byproductQuantity: 1,
    isActive: true,
  },
  {
    id: "pure_gold",
    inputItemId: "gold_ore",
    outputItemId: "gold_bar",
    inputQuantity: 1,
    outputQuantity: 1,
    durationSeconds: 120,
    byproductItemId: "coal",
    byproductChancePercent: 10,
    byproductQuantity: 1,
    isActive: true,
  },
] as const;
export const MANUFACTURING_DURATION_S_MIN = 1;
export const MANUFACTURING_DURATION_S_MAX = 86_400;
export const MANUFACTURING_QUANTITY_MAX = 1_000;
export const MANUFACTURING_RECIPE_ID_MAX = 32;

export const GAME_SETTING_DEFAULTS = {
  startingMoney: STARTING_MONEY,
  miningCooldownSeconds: MINING_COOLDOWN_S,
  miningXp: MINING_XP,
  xpPerLevelBase: XP_PER_LEVEL_BASE,
  inventoryCapacity: INVENTORY_CAPACITY,
  sellMultiplier: SELL_MULTIPLIER,
  shopEnabled: true,
} as const;

// The first mine and its ore deposits. A deposit has a spawn weight, a hardness
// (minimum pickaxe power) and a yield range per successful swing.
// The future plan adds more mines. Each mine is a row in the `mine` table with
// its own deposits, cooldown and XP. See docs/mining-system.md.
export const DEFAULT_MINE_ID = "starter_mine";
export const DEFAULT_MINE_NAME = "Starter Mine";
export const DEFAULT_MINE_DESCRIPTION =
  "The first open mine. Soft rock near the surface and harder ore deeper down.";
export type DefaultMineDeposit = {
  itemId: string;
  weight: number;
  hardness: number;
  yieldMin: number;
  yieldMax: number;
};
export const DEFAULT_MINE_DEPOSITS: DefaultMineDeposit[] = [
  { itemId: "stone", weight: 35, hardness: 1.0, yieldMin: 1, yieldMax: 2 },
  { itemId: "coal", weight: 25, hardness: 1.0, yieldMin: 1, yieldMax: 2 },
  { itemId: "copper_ore", weight: 15, hardness: 1.0, yieldMin: 1, yieldMax: 1 },
  { itemId: "iron_ore", weight: 10, hardness: 1.2, yieldMin: 1, yieldMax: 1 },
  { itemId: "cobalt_ore", weight: 5, hardness: 1.5, yieldMin: 1, yieldMax: 1 },
  { itemId: "gold_ore", weight: 7, hardness: 2.0, yieldMin: 1, yieldMax: 1 },
  { itemId: "diamond", weight: 3, hardness: 3.0, yieldMin: 1, yieldMax: 1 },
];

// Application emoji mapping. The item system stores the emoji name, never its id.
export const ITEM_EMOJIS: Record<string, string> = {
  stone: "stone",
  coal: "coal",
  copper_ore: "copper_ore",
  cobalt_ore: "cobalt_ore",
  iron_ore: "iron_ore",
  gold_ore: "gold_ore",
  diamond: "diamond",
  iron_bar: "iron_bar",
  copper_bar: "copper_bar",
  gold_bar: "gold_bar",
  scrap_metal: "scrap_metal",
  shattered_glass: "shattered_glass",
  broken_bulb: "broken_bulb",
};

export const EQUIPMENT_EMOJIS: Record<string, string> = {
  wooden_pickaxe: "wooden_pickaxe",
  stone_pickaxe: "stone_pickaxe",
  iron_pickaxe: "iron_pickaxe",
  gold_pickaxe: "gold_pickaxe",
  diamond_pickaxe: "diamond_pickaxe",
};

export const FALLBACK_EMOJIS: Record<string, string> = {
  stone: "🪨",
  coal: "⚫",
  copper_ore: "🟠",
  cobalt_ore: "🔷",
  iron_ore: "🔩",
  gold_ore: "🟡",
  diamond: "💎",
  iron_bar: "🔗",
  copper_bar: "🟫",
  gold_bar: "🪙",
  scrap_metal: "🔧",
  shattered_glass: "🪟",
  broken_bulb: "💡",
  wooden_pickaxe: "⛏️",
  stone_pickaxe: "⛏️",
  iron_pickaxe: "⛏️",
  gold_pickaxe: "⛏️",
  diamond_pickaxe: "⛏️",
};

export const DISCORD_EMOJI_CACHE_TTL_MS = 5 * 60_000;
export const DISCORD_ERROR_LIMIT = 20;
export const DISCORD_SELL_AUTOCOMPLETE_LIMIT = 25;
export const DISCORD_STATUS_HEARTBEAT_MS = 30_000;
export const DISCORD_STATUS_STALE_MS = DISCORD_STATUS_HEARTBEAT_MS * 3;

// Command names and descriptions shown on the admin Discord page. The bot app
// registers the same names with discord.js.
export const DISCORD_COMMANDS = [
  { name: "start", description: "Create your AlTycoon account" },
  { name: "profile", description: "Show your balance, level and pickaxe" },
  { name: "mine", description: "Mine one resource" },
  { name: "explore", description: "Explore for scrap materials" },
  { name: "manufacture", description: "Turn ore into pure metal" },
  { name: "inventory", description: "Show your inventory" },
  { name: "sell", description: "Sell one item or everything that can be sold" },
  { name: "shop", description: "Show pickaxes and buy one" },
  { name: "leaderboard", description: "Show the top players" },
  { name: "status", description: "Check if the API, database and bot are working" },
] as const;

export const DB_POOL_LIMIT = 5;
export const DB_POOL_TIMEOUT_S = 10;
export const DB_STATEMENT_TIMEOUT_S = 5;
export const DB_RETRY_MAX = 2;
export const JOB_BATCH_SIZE = 100;

export const QUERY_STALE_MS = 10_000;
export const QUERY_RETRY = 1;
export const TOAST_MS = 4_000;

export const REFRESH_COOKIE_NAME = "refresh_token";
