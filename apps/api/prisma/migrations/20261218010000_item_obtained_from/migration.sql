-- Add the systems that can give each item. One item may belong to both.
CREATE TYPE "ItemSource" AS ENUM ('MINING', 'EXPLORATION');

ALTER TABLE "item"
ADD COLUMN "obtained_from" "ItemSource"[] NOT NULL DEFAULT ARRAY[]::"ItemSource"[];

-- Backfill from the saved weight lists so current behavior does not change.
UPDATE "item" AS i
SET "obtained_from" = array_append(i."obtained_from", 'MINING'::"ItemSource")
FROM "game_config" AS gc,
     LATERAL jsonb_each(
       CASE WHEN jsonb_typeof(gc."value") = 'object' THEN gc."value" ELSE '{}'::jsonb END
     ) AS entry("key", "value")
WHERE gc."key" = 'mining_weights'
  AND entry."key" = i."id"
  AND jsonb_typeof(entry."value") = 'number'
  AND (entry."value" #>> '{}')::numeric > 0
  AND NOT ('MINING'::"ItemSource" = ANY(i."obtained_from"));

UPDATE "item" AS i
SET "obtained_from" = array_append(i."obtained_from", 'EXPLORATION'::"ItemSource")
FROM "game_config" AS gc,
     LATERAL jsonb_each(
       CASE WHEN jsonb_typeof(gc."value") = 'object' THEN gc."value" ELSE '{}'::jsonb END
     ) AS entry("key", "value")
WHERE gc."key" = 'exploration_weights'
  AND entry."key" = i."id"
  AND jsonb_typeof(entry."value") = 'number'
  AND (entry."value" #>> '{}')::numeric > 0
  AND NOT ('EXPLORATION'::"ItemSource" = ANY(i."obtained_from"));

-- Stone is found in both systems. Keep any saved weight the admin already set.
UPDATE "item"
SET "obtained_from" = array_append("obtained_from", 'EXPLORATION'::"ItemSource")
WHERE "id" = 'stone'
  AND NOT ('EXPLORATION'::"ItemSource" = ANY("obtained_from"));

UPDATE "game_config"
SET "value" = jsonb_set(
    CASE WHEN jsonb_typeof("value") = 'object' THEN "value" ELSE '{}'::jsonb END,
    '{stone}',
    '20'::jsonb,
    true
  ),
  "updated_at" = NOW()
WHERE "key" = 'exploration_weights'
  AND NOT ("value" ? 'stone');
