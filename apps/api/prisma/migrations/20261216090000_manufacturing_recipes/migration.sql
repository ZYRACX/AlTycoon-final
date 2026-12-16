-- Add the recipe id and batch count to the running job snapshot.
ALTER TABLE "manufacturing_job" ADD COLUMN "recipe_id" VARCHAR(64);
ALTER TABLE "manufacturing_job" ADD COLUMN "batches" INTEGER NOT NULL DEFAULT 1;
UPDATE "manufacturing_job" SET "recipe_id" = 'pure_iron' WHERE "recipe_id" IS NULL;
ALTER TABLE "manufacturing_job" ALTER COLUMN "recipe_id" SET NOT NULL;

-- Add the Copper Bar item for the pure_copper recipe.
INSERT INTO "item" ("id", "name", "description", "category", "rarity", "sell_price", "buy_price", "emoji_name", "stackable", "max_stack", "is_active", "updated_at") VALUES
  ('copper_bar', 'Copper Bar', 'Smelted copper ready for crafting.', 'MATERIAL', 'UNCOMMON', 30, 60, 'copper_bar', true, 9999, true, NOW())
ON CONFLICT ("id") DO NOTHING;

-- Move the old single recipe to the new list format and add copper and gold.
UPDATE "game_config"
SET "value" = jsonb_build_object(
      'recipes', jsonb_build_array(
        jsonb_build_object(
          'id', 'pure_iron',
          'inputItemId', 'iron_ore',
          'outputItemId', 'iron_bar',
          'inputQuantity', GREATEST(1, COALESCE((NULLIF("value"->>'ironOreCost', ''))::int, 1)),
          'outputQuantity', GREATEST(1, COALESCE((NULLIF("value"->>'pureIronOutput', ''))::int, 1)),
          'durationSeconds', GREATEST(1, COALESCE((NULLIF("value"->>'durationSeconds', ''))::int, 60)),
          'byproductItemId', NULLIF("value"->>'byproductItemId', ''),
          'byproductChancePercent', LEAST(100, GREATEST(0, COALESCE((NULLIF("value"->>'byproductChancePercent', ''))::int, 25))),
          'byproductQuantity', GREATEST(1, COALESCE((NULLIF("value"->>'byproductQuantity', ''))::int, 1)),
          'isActive', true
        ),
        jsonb_build_object(
          'id', 'pure_copper',
          'inputItemId', 'copper_ore',
          'outputItemId', 'copper_bar',
          'inputQuantity', 1,
          'outputQuantity', 1,
          'durationSeconds', 90,
          'byproductItemId', 'coal',
          'byproductChancePercent', 20,
          'byproductQuantity', 1,
          'isActive', true
        ),
        jsonb_build_object(
          'id', 'pure_gold',
          'inputItemId', 'gold_ore',
          'outputItemId', 'gold_bar',
          'inputQuantity', 1,
          'outputQuantity', 1,
          'durationSeconds', 120,
          'byproductItemId', 'coal',
          'byproductChancePercent', 10,
          'byproductQuantity', 1,
          'isActive', true
        )
      )
    ),
    "updated_at" = NOW()
WHERE "key" = 'manufacturing_config' AND NOT ("value" ? 'recipes');
