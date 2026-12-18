-- Add the exploration cooldown action.
ALTER TYPE "CooldownAction" ADD VALUE IF NOT EXISTS 'EXPLORATION';

-- Add the scrap items found by exploration. These are MATERIAL items, not
-- RESOURCE, so they never appear in mining rolls.
INSERT INTO "item" (
  "id", "name", "description", "category", "rarity", "sell_price", "buy_price",
  "emoji_name", "stackable", "max_stack", "is_active", "updated_at"
) VALUES
  ('scrap_metal', 'Scrap Metal', 'Leftover metal pieces found while exploring. Can be recycled later.', 'MATERIAL', 'COMMON', 8, 0, 'scrap_metal', true, 9999, true, NOW()),
  ('shattered_glass', 'Shattered Glass', 'Broken glass shards found while exploring. Can be recycled later.', 'MATERIAL', 'COMMON', 4, 0, 'shattered_glass', true, 9999, true, NOW()),
  ('broken_bulb', 'Broken Bulb', 'A dead light bulb found while exploring. Can be recycled later.', 'MATERIAL', 'COMMON', 3, 0, 'broken_bulb', true, 9999, true, NOW())
ON CONFLICT ("id") DO NOTHING;

-- Seed the exploration weights. ON CONFLICT keeps any admin edits.
INSERT INTO "game_config" ("id", "key", "value", "updated_at") VALUES
  (gen_random_uuid(), 'exploration_weights', '{"scrap_metal":50,"shattered_glass":30,"broken_bulb":20}'::jsonb, NOW())
ON CONFLICT ("key") DO NOTHING;
