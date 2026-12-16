import { z } from "zod";
import {
  DISCORD_ERROR_LIMIT,
  MANUFACTURING_QUANTITY_MAX,
  MAX_ITEM_QUANTITY,
} from "../constants";
import { EquipmentIdSchema, ItemIdSchema, ManufacturingRecipeIdSchema } from "./game";

// Discord IDs are numeric snowflakes. The bot is the only caller of these
// routes, and the API still validates every field and every game rule.
export const DiscordIdSchema = z
  .string()
  .trim()
  .regex(/^\d{5,25}$/, "Use a Discord user id.");

export const BotPlayerStartSchema = z
  .object({
    discordId: DiscordIdSchema,
    username: z.string().trim().max(64).nullable().optional(),
    displayName: z.string().trim().max(64).nullable().optional(),
  })
  .strict();

export const BotSellSchema = z
  .object({
    itemId: ItemIdSchema.optional(),
    quantity: z.number().int().min(1).max(MAX_ITEM_QUANTITY).optional(),
  })
  .strict()
  .refine((value) => value.quantity === undefined || value.itemId !== undefined, {
    message: "Give an item when you give an amount.",
    path: ["itemId"],
  });

export const BotEquipmentSchema = z
  .object({
    equipmentId: EquipmentIdSchema,
  })
  .strict();

export const BotManufacturingStartSchema = z
  .object({
    recipeId: ManufacturingRecipeIdSchema,
    quantity: z.number().int().min(1).max(MANUFACTURING_QUANTITY_MAX).optional(),
  })
  .strict();

export const BotEmojiRecordSchema = z
  .object({
    id: z.string().trim().min(1).max(32),
    name: z.string().trim().min(1).max(64),
    animated: z.boolean(),
  })
  .strict();

export const BotErrorRecordSchema = z
  .object({
    at: z.string().datetime(),
    context: z.string().trim().max(64),
    message: z.string().trim().max(500),
  })
  .strict();

export const BotStatusReportSchema = z
  .object({
    connected: z.boolean(),
    botUsername: z.string().trim().max(100).nullable(),
    applicationId: z.string().trim().max(32).nullable(),
    commandsRegistered: z.number().int().min(0).max(200),
    lastConnectedAt: z.string().datetime().nullable(),
    lastEmojiRefreshAt: z.string().datetime().nullable(),
    emojis: z.array(BotEmojiRecordSchema).max(100),
    recentErrors: z.array(BotErrorRecordSchema).max(DISCORD_ERROR_LIMIT),
  })
  .strict();

export type BotPlayerStartInput = z.infer<typeof BotPlayerStartSchema>;
export type BotSellInput = z.infer<typeof BotSellSchema>;
export type BotEquipmentInput = z.infer<typeof BotEquipmentSchema>;
export type BotManufacturingStartInput = z.infer<typeof BotManufacturingStartSchema>;
export type BotStatusReportInput = z.infer<typeof BotStatusReportSchema>;
