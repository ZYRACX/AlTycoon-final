-- Add cobalt as an active mineable resource. Preserve any custom mining weights.
INSERT INTO "item" (
  "id", "name", "description", "category", "rarity", "sell_price", "buy_price",
  "emoji_name", "stackable", "max_stack", "is_active", "updated_at"
) VALUES (
  'cobalt_ore', 'Cobalt Ore', 'A hard, bluish ore prized for durable alloys.',
  'RESOURCE', 'RARE', 50, 100, 'cobalt_ore', true, 9999, true, NOW()
)
ON CONFLICT ("id") DO NOTHING;

UPDATE "game_config"
SET "value" = jsonb_set(
  CASE WHEN jsonb_typeof("value") = 'object' THEN "value" ELSE '{}'::jsonb END,
  '{cobalt_ore}',
  '5'::jsonb,
  true
),
"updated_at" = NOW()
WHERE "key" = 'mining_weights'
  AND NOT ("value" ? 'cobalt_ore');
