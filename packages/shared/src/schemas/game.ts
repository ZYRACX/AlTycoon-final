import { z } from "zod";
import {
  ADMIN_PLAYER_QUERY_MAX,
  ADMIN_REASON_MAX,
  AUDIT_LOG_PAGE_SIZE,
  EQUIPMENT_LEVEL_MAX,
  EQUIPMENT_MULTIPLIER_MAX,
  EQUIPMENT_MULTIPLIER_MIN,
  INVENTORY_CAPACITY,
  ITEM_CATEGORIES,
  ITEM_DESCRIPTION_MAX,
  ITEM_SOURCES,
  ITEM_EMOJI_NAME_MAX,
  ITEM_ID_MAX,
  ITEM_ID_MIN,
  ITEM_MAX_STACK_MAX,
  ITEM_NAME_MAX,
  ITEM_PRICE_MAX,
  ITEM_RARITIES,
  MAX_ITEM_QUANTITY,
  MAX_MINE_DEPOSITS,
  MAX_MINING_WEIGHTS,
  MINE_DEPOSIT_HARDNESS_DEFAULT,
  MINE_DEPOSIT_WEIGHT_DEFAULT,
  MINE_DEPOSIT_YIELD_MAX_DEFAULT,
  MINE_DEPOSIT_YIELD_MIN_DEFAULT,
  MINE_DEPTH_MAX,
  MINE_DEPTH_MIN,
  MINE_DESCRIPTION_MAX,
  MINE_HARDNESS_MAX,
  MINE_HARDNESS_MIN,
  MINE_ID_MAX,
  MINE_NAME_MAX,
  MINE_SORT_ORDER_MAX,
  MINE_WEIGHT_MAX,
  MINING_COOLDOWN_S,
  MINING_XP,
  MANUFACTURING_DURATION_S_MAX,
  MANUFACTURING_DURATION_S_MIN,
  MANUFACTURING_QUANTITY_MAX,
  MANUFACTURING_RECIPE_ID_MAX,
  MANUFACTURING_RECIPES_MAX,
  PAGE_SIZE,
  PAGE_SIZE_MAX,
  TRANSACTION_TYPES,
  AUDIT_ACTIONS,
  GAME_SETTING_DEFAULTS,
} from "../constants";

export const ItemIdSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(ITEM_ID_MIN)
  .max(ITEM_ID_MAX)
  .regex(/^[a-z0-9_]+$/, "Use small letters, digits and _ only.");

export const ItemCategorySchema = z.enum(ITEM_CATEGORIES);
const ItemSourceSchema = z.enum(ITEM_SOURCES);
const ObtainedFromSchema = z.array(ItemSourceSchema).refine(
  (sources) => new Set(sources).size === sources.length,
  "Each source may appear only once.",
);
export const ItemRaritySchema = z.enum(ITEM_RARITIES);
export const TransactionTypeSchema = z.enum(TRANSACTION_TYPES);
export const AuditActionSchema = z.enum(AUDIT_ACTIONS);

const ItemBaseSchema = z.object({
  name: z.string().trim().min(1).max(ITEM_NAME_MAX),
  description: z.string().trim().max(ITEM_DESCRIPTION_MAX).default(""),
  category: ItemCategorySchema,
  rarity: ItemRaritySchema,
  sellPrice: z.number().int().min(0).max(ITEM_PRICE_MAX),
  buyPrice: z.number().int().min(0).max(ITEM_PRICE_MAX),
  emojiName: z
    .string()
    .trim()
    .min(1)
    .max(ITEM_EMOJI_NAME_MAX)
    .regex(/^[\p{L}\p{N}_-]+$/u, "Use letters, digits, _ or - only."),
  stackable: z.boolean().default(true),
  maxStack: z.number().int().min(1).max(ITEM_MAX_STACK_MAX).default(9999),
  isActive: z.boolean().default(true),
  obtainedFrom: ObtainedFromSchema,
});

export const ItemCreateSchema = ItemBaseSchema.extend({
  id: ItemIdSchema,
  obtainedFrom: ObtainedFromSchema.default([]),
}).strict();
export const ItemUpdateSchema = ItemBaseSchema.partial().strict().refine(
  (value) => Object.keys(value).length > 0,
  "Give at least one field to change.",
);

export const EquipmentIdSchema = ItemIdSchema;

const EquipmentBaseSchema = z.object({
  name: z.string().trim().min(1).max(ITEM_NAME_MAX),
  description: z.string().trim().max(ITEM_DESCRIPTION_MAX).default(""),
  price: z.number().int().min(0).max(ITEM_PRICE_MAX),
  miningMultiplier: z
    .number()
    .min(EQUIPMENT_MULTIPLIER_MIN)
    .max(EQUIPMENT_MULTIPLIER_MAX),
  requiredLevel: z.number().int().min(1).max(EQUIPMENT_LEVEL_MAX).default(1),
  isActive: z.boolean().default(true),
});

export const EquipmentCreateSchema = EquipmentBaseSchema.extend({ id: EquipmentIdSchema }).strict();
export const EquipmentUpdateSchema = EquipmentBaseSchema.partial().strict().refine(
  (value) => Object.keys(value).length > 0,
  "Give at least one field to change.",
);

export const PageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE),
});

export const ItemListQuerySchema = z
  .object({
    query: z.string().trim().max(ADMIN_PLAYER_QUERY_MAX).optional(),
    category: ItemCategorySchema.optional(),
    rarity: ItemRaritySchema.optional(),
    active: z.enum(["true", "false"]).optional(),
    sortBy: z.enum(["name", "sellPrice", "rarity", "createdAt"]).default("name"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE),
  })
  .strict();

export const PlayerListQuerySchema = z
  .object({
    query: z.string().trim().max(ADMIN_PLAYER_QUERY_MAX).optional(),
    level: z.coerce.number().int().min(1).optional(),
    registeredFrom: z.string().datetime().optional(),
    registeredTo: z.string().datetime().optional(),
    sortBy: z.enum(["balance", "xp", "level", "createdAt", "lastActiveAt"]).default("createdAt"),
    sortDir: z.enum(["asc", "desc"]).default("desc"),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE),
  })
  .strict();

export const PlayerActivityQuerySchema = z.object({
  action: z.enum(["MINING", "EXPLORATION"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(25),
}).strict();

export const SystemAnalysisQuerySchema = z.object({
  action: z.enum(["MINING", "EXPLORATION"]).default("MINING"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(25),
}).strict();

export const PlayerUpdateSchema = z
  .object({
    username: z.string().trim().min(1).max(64).optional(),
    displayName: z.string().trim().min(1).max(64).optional(),
    banned: z.boolean().optional(),
    reason: z.string().trim().max(ADMIN_REASON_MAX).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.username !== undefined ||
      value.displayName !== undefined ||
      value.banned !== undefined,
    "Give at least one field to change.",
  )
  .refine(
    (value) => value.banned !== true || (value.reason !== undefined && value.reason.length > 0),
    { message: "A restriction needs a reason.", path: ["reason"] },
  );

export const BalanceAdjustmentSchema = z
  .object({
    amount: z
      .number()
      .int()
      .min(-ITEM_PRICE_MAX)
      .max(ITEM_PRICE_MAX)
      .refine((value) => value !== 0, "The amount must not be zero."),
    reason: z.string().trim().min(1).max(ADMIN_REASON_MAX),
  })
  .strict();

export const PlayerItemChangeSchema = z
  .object({
    itemId: ItemIdSchema,
    quantity: z
      .number()
      .int()
      .min(-MAX_ITEM_QUANTITY)
      .max(MAX_ITEM_QUANTITY)
      .refine((value) => value !== 0, "The quantity must not be zero."),
    reason: z.string().trim().min(1).max(ADMIN_REASON_MAX),
  })
  .strict();

export const InventoryListQuerySchema = z
  .object({
    query: z.string().trim().max(ADMIN_PLAYER_QUERY_MAX).optional(),
    playerId: z.string().uuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE),
  })
  .strict();

export const InventoryHistoryQuerySchema = PageQuerySchema.extend({
  playerId: z.string().uuid().optional(),
}).strict();

export const TransactionListQuerySchema = z
  .object({
    type: TransactionTypeSchema.optional(),
    playerId: z.string().uuid().optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE),
  })
  .strict();

export const MiningWeightsSchema = z
  .record(ItemIdSchema, z.number().min(0).max(1_000_000))
  .refine(
    (weights) => Object.keys(weights).length <= MAX_MINING_WEIGHTS,
    `At most ${MAX_MINING_WEIGHTS} weights.`,
  );

export const MineIdSchema = ItemIdSchema.max(MINE_ID_MAX);

export const MineDepositInputSchema = z
  .object({
    itemId: ItemIdSchema,
    weight: z.number().int().min(0).max(MINE_WEIGHT_MAX),
    hardness: z.number().min(MINE_HARDNESS_MIN).max(MINE_HARDNESS_MAX),
    yieldMin: z.number().int().min(1).max(MAX_ITEM_QUANTITY),
    yieldMax: z.number().int().min(1).max(MAX_ITEM_QUANTITY),
  })
  .strict()
  .refine((deposit) => deposit.yieldMax >= deposit.yieldMin, {
    message: "Yield maximum must be at least the yield minimum.",
    path: ["yieldMax"],
  });

const MineDepositListSchema = z
  .array(MineDepositInputSchema)
  .max(MAX_MINE_DEPOSITS, `At most ${MAX_MINE_DEPOSITS} deposits.`)
  .refine(
    (deposits) => new Set(deposits.map((deposit) => deposit.itemId)).size === deposits.length,
    "Each item may appear only once in a mine.",
  );

const MineBaseSchema = z.object({
  name: z.string().trim().min(1).max(MINE_NAME_MAX),
  description: z.string().trim().max(MINE_DESCRIPTION_MAX).default(""),
  depth: z.number().int().min(MINE_DEPTH_MIN).max(MINE_DEPTH_MAX).default(1),
  cooldownSeconds: z.number().int().min(1).max(86_400).default(MINING_COOLDOWN_S),
  xpPerRoll: z.number().int().min(0).max(100_000).default(MINING_XP),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(MINE_SORT_ORDER_MAX).default(0),
});

export const MineCreateSchema = MineBaseSchema.extend({
  id: MineIdSchema,
  deposits: MineDepositListSchema.default([]),
  reason: z.string().trim().max(ADMIN_REASON_MAX).optional(),
}).strict();

export const MineUpdateSchema = MineBaseSchema.partial()
  .extend({
    deposits: MineDepositListSchema.optional(),
    reason: z.string().trim().max(ADMIN_REASON_MAX).optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).some((key) => key !== "reason"),
    "Give at least one field to change.",
  );

export const MineStatisticsQuerySchema = z
  .object({ mineId: MineIdSchema.optional() })
  .strict();

export const MiningConfigUpdateSchema = z
  .object({
    mineId: MineIdSchema.optional(),
    cooldownSeconds: z.number().int().min(1).max(86_400).optional(),
    miningXp: z.number().int().min(0).max(100_000).optional(),
    weights: MiningWeightsSchema.optional(),
    deposits: MineDepositListSchema.optional(),
    reason: z.string().trim().max(ADMIN_REASON_MAX).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.cooldownSeconds !== undefined ||
      value.miningXp !== undefined ||
      value.weights !== undefined ||
      value.deposits !== undefined,
    "Give at least one field to change.",
  );

export const ExplorationWeightsSchema = z
  .record(ItemIdSchema, z.number().min(0).max(1_000_000))
  .refine(
    (weights) => Object.keys(weights).length <= MAX_MINING_WEIGHTS,
    `At most ${MAX_MINING_WEIGHTS} weights.`,
  );

export const ExplorationConfigUpdateSchema = z
  .object({
    weights: ExplorationWeightsSchema.optional(),
    reason: z.string().trim().max(ADMIN_REASON_MAX).optional(),
  })
  .strict()
  .refine((value) => value.weights !== undefined, "Give at least one field to change.");

export const ManufacturingRecipeIdSchema = ItemIdSchema.max(MANUFACTURING_RECIPE_ID_MAX);

export const ManufacturingRecipeInputSchema = z
  .object({
    id: ManufacturingRecipeIdSchema,
    inputItemId: ItemIdSchema,
    outputItemId: ItemIdSchema,
    inputQuantity: z.number().int().min(1).max(MANUFACTURING_QUANTITY_MAX),
    outputQuantity: z.number().int().min(1).max(MANUFACTURING_QUANTITY_MAX),
    durationSeconds: z
      .number()
      .int()
      .min(MANUFACTURING_DURATION_S_MIN)
      .max(MANUFACTURING_DURATION_S_MAX),
    byproductItemId: ItemIdSchema.nullable(),
    byproductChancePercent: z.number().int().min(0).max(100),
    byproductQuantity: z.number().int().min(1).max(MANUFACTURING_QUANTITY_MAX),
    isActive: z.boolean(),
  })
  .strict();

export const ManufacturingConfigUpdateSchema = z
  .object({
    recipes: z
      .array(ManufacturingRecipeInputSchema)
      .max(MANUFACTURING_RECIPES_MAX, `At most ${MANUFACTURING_RECIPES_MAX} recipes.`)
      .refine(
        (recipes) => new Set(recipes.map((recipe) => recipe.id)).size === recipes.length,
        "Each recipe id must be unique.",
      ),
    reason: z.string().trim().max(ADMIN_REASON_MAX).optional(),
  })
  .strict();

export const EconomyConfigUpdateSchema = z
  .object({
    startingMoney: z.number().int().min(0).max(ITEM_PRICE_MAX).optional(),
    sellMultiplier: z.number().min(0.01).max(100).optional(),
    shopEnabled: z.boolean().optional(),
    reason: z.string().trim().max(ADMIN_REASON_MAX).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.startingMoney !== undefined ||
      value.sellMultiplier !== undefined ||
      value.shopEnabled !== undefined,
    "Give at least one field to change.",
  );

export const SettingsUpdateSchema = z
  .object({
    startingMoney: z.number().int().min(0).max(ITEM_PRICE_MAX).optional(),
    miningCooldownSeconds: z.number().int().min(1).max(86_400).optional(),
    miningXp: z.number().int().min(0).max(100_000).optional(),
    xpPerLevelBase: z.number().int().min(1).max(1_000_000).optional(),
    inventoryCapacity: z.number().int().min(1).max(MAX_ITEM_QUANTITY).optional(),
    sellMultiplier: z.number().min(0.01).max(100).optional(),
    shopEnabled: z.boolean().optional(),
    reason: z.string().trim().max(ADMIN_REASON_MAX).optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).some((key) => key !== "reason"),
    "Give at least one setting to change.",
  );

export const AuditLogQuerySchema = z
  .object({
    action: AuditActionSchema.optional(),
    administratorId: z.string().uuid().optional(),
    targetId: z.string().trim().max(100).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(AUDIT_LOG_PAGE_SIZE),
  })
  .strict();

export const LeaderboardQuerySchema = z
  .object({
    sortBy: z.enum(["money", "xp", "level"]).default("money"),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .strict();

// The shared default settings shape, used by the settings form.
export const DEFAULT_SETTINGS_VIEW = GAME_SETTING_DEFAULTS;

export type ItemCreateInput = z.infer<typeof ItemCreateSchema>;
export type ItemUpdateInput = z.infer<typeof ItemUpdateSchema>;
export type EquipmentCreateInput = z.infer<typeof EquipmentCreateSchema>;
export type EquipmentUpdateInput = z.infer<typeof EquipmentUpdateSchema>;
export type PageQueryInput = z.infer<typeof PageQuerySchema>;
export type ItemListQueryInput = z.infer<typeof ItemListQuerySchema>;
export type PlayerListQueryInput = z.infer<typeof PlayerListQuerySchema>;
export type PlayerActivityQueryInput = z.infer<typeof PlayerActivityQuerySchema>;
export type SystemAnalysisQueryInput = z.infer<typeof SystemAnalysisQuerySchema>;
export type PlayerUpdateInput = z.infer<typeof PlayerUpdateSchema>;
export type BalanceAdjustmentInput = z.infer<typeof BalanceAdjustmentSchema>;
export type PlayerItemChangeInput = z.infer<typeof PlayerItemChangeSchema>;
export type InventoryListQueryInput = z.infer<typeof InventoryListQuerySchema>;
export type InventoryHistoryQueryInput = z.infer<typeof InventoryHistoryQuerySchema>;
export type TransactionListQueryInput = z.infer<typeof TransactionListQuerySchema>;
export type MiningConfigUpdateInput = z.infer<typeof MiningConfigUpdateSchema>;
export type MineDepositInput = z.infer<typeof MineDepositInputSchema>;
export type MineCreateInput = z.infer<typeof MineCreateSchema>;
export type MineUpdateInput = z.infer<typeof MineUpdateSchema>;
export type MineStatisticsQueryInput = z.infer<typeof MineStatisticsQuerySchema>;
export type ExplorationConfigUpdateInput = z.infer<typeof ExplorationConfigUpdateSchema>;
export type ManufacturingRecipeInput = z.infer<typeof ManufacturingRecipeInputSchema>;
export type ManufacturingConfigUpdateInput = z.infer<typeof ManufacturingConfigUpdateSchema>;
export type EconomyConfigUpdateInput = z.infer<typeof EconomyConfigUpdateSchema>;
export type SettingsUpdateInput = z.infer<typeof SettingsUpdateSchema>;
export type AuditLogQueryInput = z.infer<typeof AuditLogQuerySchema>;
export type LeaderboardQueryInput = z.infer<typeof LeaderboardQuerySchema>;
