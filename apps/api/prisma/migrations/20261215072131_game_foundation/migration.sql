-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('OWNER', 'ADMINISTRATOR', 'MODERATOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "ItemCategory" AS ENUM ('RESOURCE', 'MATERIAL', 'TOOL', 'MISC');

-- CreateEnum
CREATE TYPE "ItemRarity" AS ENUM ('COMMON', 'UNCOMMON', 'RARE', 'VERY_RARE', 'LEGENDARY');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('REGISTRATION', 'SELL', 'PURCHASE', 'ADMIN_ADJUSTMENT');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('BALANCE_ADJUSTMENT', 'ITEM_GRANT', 'ITEM_REMOVE', 'ITEM_CREATE', 'ITEM_UPDATE', 'ITEM_DISABLE', 'PLAYER_RESTRICT', 'PLAYER_UNRESTRICT', 'PLAYER_UPDATE', 'EQUIPMENT_CREATE', 'EQUIPMENT_UPDATE', 'EQUIPMENT_DISABLE', 'CONFIG_UPDATE', 'ADMIN_ACCOUNT_CHANGE');

-- CreateEnum
CREATE TYPE "CooldownAction" AS ENUM ('MINING');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "admin_role" "AdminRole";

-- CreateTable
CREATE TABLE "player" (
    "id" UUID NOT NULL,
    "discord_id" TEXT NOT NULL,
    "username" TEXT,
    "display_name" TEXT NOT NULL DEFAULT '',
    "money" INTEGER NOT NULL DEFAULT 100,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 1,
    "current_equipment_id" VARCHAR(64),
    "banned_at" TIMESTAMPTZ,
    "ban_reason" TEXT,
    "last_active_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item" (
    "id" VARCHAR(64) NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" "ItemCategory" NOT NULL DEFAULT 'RESOURCE',
    "rarity" "ItemRarity" NOT NULL DEFAULT 'COMMON',
    "sell_price" INTEGER NOT NULL DEFAULT 0,
    "buy_price" INTEGER NOT NULL DEFAULT 0,
    "emoji_name" TEXT NOT NULL,
    "stackable" BOOLEAN NOT NULL DEFAULT true,
    "max_stack" INTEGER NOT NULL DEFAULT 9999,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "item_id" VARCHAR(64) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment" (
    "id" VARCHAR(64) NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "price" INTEGER NOT NULL DEFAULT 0,
    "mining_multiplier" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "required_level" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_equipment" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "equipment_id" VARCHAR(64) NOT NULL,
    "acquired_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "player_equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transaction" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "type" "TransactionType" NOT NULL,
    "amount" INTEGER NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_stats" (
    "player_id" UUID NOT NULL,
    "total_mined" INTEGER NOT NULL DEFAULT 0,
    "total_items_collected" INTEGER NOT NULL DEFAULT 0,
    "total_money_earned" INTEGER NOT NULL DEFAULT 0,
    "total_money_spent" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "player_stats_pkey" PRIMARY KEY ("player_id")
);

-- CreateTable
CREATE TABLE "game_config" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "game_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "admin_username" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "target_type" TEXT,
    "target_id" TEXT,
    "metadata" JSONB,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cooldown" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "action" "CooldownAction" NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "cooldown_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mining_operation" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "item_id" VARCHAR(64) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "xp" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "mining_operation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "player_discord_id_key" ON "player"("discord_id");

-- CreateIndex
CREATE INDEX "player_level_idx" ON "player"("level");

-- CreateIndex
CREATE INDEX "player_money_idx" ON "player"("money");

-- CreateIndex
CREATE INDEX "player_created_at_idx" ON "player"("created_at");

-- CreateIndex
CREATE INDEX "player_last_active_at_idx" ON "player"("last_active_at");

-- CreateIndex
CREATE INDEX "item_category_idx" ON "item"("category");

-- CreateIndex
CREATE INDEX "item_rarity_idx" ON "item"("rarity");

-- CreateIndex
CREATE INDEX "item_is_active_idx" ON "item"("is_active");

-- CreateIndex
CREATE INDEX "inventory_item_id_idx" ON "inventory"("item_id");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_player_id_item_id_key" ON "inventory"("player_id", "item_id");

-- CreateIndex
CREATE INDEX "equipment_is_active_idx" ON "equipment"("is_active");

-- CreateIndex
CREATE INDEX "player_equipment_player_id_idx" ON "player_equipment"("player_id");

-- CreateIndex
CREATE UNIQUE INDEX "player_equipment_player_id_equipment_id_key" ON "player_equipment"("player_id", "equipment_id");

-- CreateIndex
CREATE INDEX "transaction_player_id_created_at_idx" ON "transaction"("player_id", "created_at");

-- CreateIndex
CREATE INDEX "transaction_type_created_at_idx" ON "transaction"("type", "created_at");

-- CreateIndex
CREATE INDEX "transaction_created_at_idx" ON "transaction"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "game_config_key_key" ON "game_config"("key");

-- CreateIndex
CREATE INDEX "audit_log_created_at_idx" ON "audit_log"("created_at");

-- CreateIndex
CREATE INDEX "audit_log_administrator_id_created_at_idx" ON "audit_log"("administrator_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_log_action_created_at_idx" ON "audit_log"("action", "created_at");

-- CreateIndex
CREATE INDEX "audit_log_target_id_created_at_idx" ON "audit_log"("target_id", "created_at");

-- CreateIndex
CREATE INDEX "cooldown_expires_at_idx" ON "cooldown"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "cooldown_player_id_action_key" ON "cooldown"("player_id", "action");

-- CreateIndex
CREATE INDEX "mining_operation_player_id_created_at_idx" ON "mining_operation"("player_id", "created_at");

-- CreateIndex
CREATE INDEX "mining_operation_created_at_idx" ON "mining_operation"("created_at");

-- CreateIndex
CREATE INDEX "mining_operation_item_id_idx" ON "mining_operation"("item_id");

-- AddForeignKey
ALTER TABLE "player" ADD CONSTRAINT "player_current_equipment_id_fkey" FOREIGN KEY ("current_equipment_id") REFERENCES "equipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_equipment" ADD CONSTRAINT "player_equipment_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_equipment" ADD CONSTRAINT "player_equipment_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_stats" ADD CONSTRAINT "player_stats_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cooldown" ADD CONSTRAINT "cooldown_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mining_operation" ADD CONSTRAINT "mining_operation_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mining_operation" ADD CONSTRAINT "mining_operation_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Seed the MVP item registry. ON CONFLICT keeps any existing admin changes.
INSERT INTO "item" ("id", "name", "description", "category", "rarity", "sell_price", "buy_price", "emoji_name", "stackable", "max_stack", "is_active", "updated_at") VALUES
  ('stone', 'Stone', 'A common rock from the mine.', 'RESOURCE', 'COMMON', 2, 5, 'stone', true, 9999, true, NOW()),
  ('coal', 'Coal', 'A dark fuel ore.', 'RESOURCE', 'COMMON', 5, 10, 'coal', true, 9999, true, NOW()),
  ('copper_ore', 'Copper Ore', 'A soft, conductive ore.', 'RESOURCE', 'UNCOMMON', 12, 25, 'copper_ore', true, 9999, true, NOW()),
  ('iron_ore', 'Iron Ore', 'A sturdy ore used for tools.', 'RESOURCE', 'UNCOMMON', 25, 50, 'iron_ore', true, 9999, true, NOW()),
  ('gold_ore', 'Gold Ore', 'A rare, valuable ore.', 'RESOURCE', 'RARE', 80, 160, 'gold_ore', true, 9999, true, NOW()),
  ('diamond', 'Diamond', 'A very rare, brilliant gem.', 'RESOURCE', 'VERY_RARE', 300, 600, 'diamond', true, 9999, true, NOW()),
  ('iron_bar', 'Iron Bar', 'Smelted iron ready for crafting.', 'MATERIAL', 'UNCOMMON', 60, 120, 'iron_bar', true, 9999, true, NOW()),
  ('gold_bar', 'Gold Bar', 'Smelted gold ready for crafting.', 'MATERIAL', 'RARE', 180, 360, 'gold_bar', true, 9999, true, NOW())
ON CONFLICT ("id") DO NOTHING;

-- Seed the starter equipment and pickaxe shop.
INSERT INTO "equipment" ("id", "name", "description", "price", "mining_multiplier", "required_level", "is_active", "updated_at") VALUES
  ('wooden_pickaxe', 'Wooden Pickaxe', 'The starter pickaxe. Every miner begins here.', 0, 1.0, 1, true, NOW()),
  ('stone_pickaxe', 'Stone Pickaxe', 'A sturdier pickaxe with a small mining bonus.', 250, 1.2, 1, true, NOW()),
  ('iron_pickaxe', 'Iron Pickaxe', 'A reliable pickaxe for steady miners.', 1000, 1.5, 1, true, NOW()),
  ('gold_pickaxe', 'Gold Pickaxe', 'A fast pickaxe that doubles yield.', 5000, 2.0, 1, true, NOW()),
  ('diamond_pickaxe', 'Diamond Pickaxe', 'The best pickaxe. Triples yield.', 20000, 3.0, 1, true, NOW())
ON CONFLICT ("id") DO NOTHING;

-- Seed the editable game settings.
INSERT INTO "game_config" ("id", "key", "value", "updated_at") VALUES
  (gen_random_uuid(), 'starting_money', '100'::jsonb, NOW()),
  (gen_random_uuid(), 'mining_cooldown_seconds', '30'::jsonb, NOW()),
  (gen_random_uuid(), 'mining_xp', '10'::jsonb, NOW()),
  (gen_random_uuid(), 'xp_per_level_base', '100'::jsonb, NOW()),
  (gen_random_uuid(), 'inventory_capacity', '100'::jsonb, NOW()),
  (gen_random_uuid(), 'sell_multiplier', '1'::jsonb, NOW()),
  (gen_random_uuid(), 'shop_enabled', 'true'::jsonb, NOW()),
  (gen_random_uuid(), 'mining_weights', '{"stone":40,"coal":25,"copper_ore":15,"iron_ore":10,"gold_ore":7,"diamond":3}'::jsonb, NOW())
ON CONFLICT ("key") DO NOTHING;
