-- Mining rework: one first-class mine (`starter_mine`) with ore deposits.
-- The schema supports more mines. See docs/mining-system.md.

-- Audit actions for mine management.
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'MINE_CREATE';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'MINE_UPDATE';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'MINE_DISABLE';

-- CreateTable
CREATE TABLE "mine" (
    "id" VARCHAR(64) NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "depth" INTEGER NOT NULL DEFAULT 1,
    "cooldown_seconds" INTEGER NOT NULL DEFAULT 30,
    "xp_per_roll" INTEGER NOT NULL DEFAULT 10,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "mine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mine_deposit" (
    "id" UUID NOT NULL,
    "mine_id" VARCHAR(64) NOT NULL,
    "item_id" VARCHAR(64) NOT NULL,
    "weight" INTEGER NOT NULL DEFAULT 10,
    "hardness" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "yield_min" INTEGER NOT NULL DEFAULT 1,
    "yield_max" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "mine_deposit_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "mining_operation" ADD COLUMN "mine_id" VARCHAR(64);

-- CreateIndex
CREATE INDEX "mine_is_active_idx" ON "mine"("is_active");

-- CreateIndex
CREATE INDEX "mine_deposit_item_id_idx" ON "mine_deposit"("item_id");

-- CreateIndex
CREATE UNIQUE INDEX "mine_deposit_mine_id_item_id_key" ON "mine_deposit"("mine_id", "item_id");

-- CreateIndex
CREATE INDEX "mining_operation_mine_id_created_at_idx" ON "mining_operation"("mine_id", "created_at");

-- AddForeignKey
ALTER TABLE "mine_deposit" ADD CONSTRAINT "mine_deposit_mine_id_fkey" FOREIGN KEY ("mine_id") REFERENCES "mine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mine_deposit" ADD CONSTRAINT "mine_deposit_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mining_operation" ADD CONSTRAINT "mining_operation_mine_id_fkey" FOREIGN KEY ("mine_id") REFERENCES "mine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed the first mine from the current mining settings so behavior is kept.
INSERT INTO "mine" (
  "id", "name", "description", "depth", "cooldown_seconds", "xp_per_roll",
  "is_active", "sort_order", "updated_at"
) VALUES (
  'starter_mine',
  'Starter Mine',
  'The first open mine. Soft rock near the surface and harder ore deeper down.',
  1,
  COALESCE((
    SELECT CASE WHEN jsonb_typeof("value") = 'number' THEN ("value" #>> '{}')::int END
    FROM "game_config" WHERE "key" = 'mining_cooldown_seconds'
  ), 30),
  COALESCE((
    SELECT CASE WHEN jsonb_typeof("value") = 'number' THEN ("value" #>> '{}')::int END
    FROM "game_config" WHERE "key" = 'mining_xp'
  ), 10),
  true,
  0,
  NOW()
)
ON CONFLICT ("id") DO NOTHING;

-- Seed the ore deposits from the saved `mining_weights` list. Hardness is set
-- per ore: harder ore needs a better pickaxe.
INSERT INTO "mine_deposit" (
  "id", "mine_id", "item_id", "weight", "hardness",
  "yield_min", "yield_max", "updated_at"
)
SELECT
  gen_random_uuid(),
  'starter_mine',
  i."id",
  GREATEST(1, LEAST(1000000, FLOOR((entry."value" #>> '{}')::numeric)::int)),
  CASE i."id"
    WHEN 'iron_ore' THEN 1.2
    WHEN 'cobalt_ore' THEN 1.5
    WHEN 'gold_ore' THEN 2.0
    WHEN 'diamond' THEN 3.0
    ELSE 1.0
  END,
  1,
  CASE WHEN i."id" IN ('stone', 'coal') THEN 2 ELSE 1 END,
  NOW()
FROM "item" AS i
JOIN "game_config" AS gc ON gc."key" = 'mining_weights'
CROSS JOIN LATERAL jsonb_each(
  CASE WHEN jsonb_typeof(gc."value") = 'object' THEN gc."value" ELSE '{}'::jsonb END
) AS entry("key", "value")
WHERE entry."key" = i."id"
  AND jsonb_typeof(entry."value") = 'number'
  AND (entry."value" #>> '{}')::numeric > 0
ON CONFLICT ("mine_id", "item_id") DO NOTHING;

-- Fallback deposits if no saved weight list exists.
INSERT INTO "mine_deposit" (
  "id", "mine_id", "item_id", "weight", "hardness",
  "yield_min", "yield_max", "updated_at"
)
SELECT
  gen_random_uuid(),
  'starter_mine',
  i."id",
  d."weight",
  d."hardness",
  1,
  d."yield_max",
  NOW()
FROM (
  VALUES
    ('stone', 35, 1.0, 2),
    ('coal', 25, 1.0, 2),
    ('copper_ore', 15, 1.0, 1),
    ('iron_ore', 10, 1.2, 1),
    ('cobalt_ore', 5, 1.5, 1),
    ('gold_ore', 7, 2.0, 1),
    ('diamond', 3, 3.0, 1)
) AS d("item_id", "weight", "hardness", "yield_max")
JOIN "item" AS i ON i."id" = d."item_id"
WHERE NOT EXISTS (
  SELECT 1 FROM "mine_deposit" WHERE "mine_id" = 'starter_mine'
)
ON CONFLICT ("mine_id", "item_id") DO NOTHING;

-- Keep the ore list consistent with the new deposit table.
UPDATE "item"
SET "obtained_from" = array_append("obtained_from", 'MINING'::"ItemSource")
WHERE "id" IN (SELECT "item_id" FROM "mine_deposit" WHERE "mine_id" = 'starter_mine')
  AND NOT ('MINING'::"ItemSource" = ANY("obtained_from"));

-- Existing mining history belongs to the first mine.
UPDATE "mining_operation"
SET "mine_id" = 'starter_mine'
WHERE "mine_id" IS NULL;
