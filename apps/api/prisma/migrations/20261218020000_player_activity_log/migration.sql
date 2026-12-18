CREATE TYPE "PlayerActivityAction" AS ENUM ('MINING', 'EXPLORATION');
CREATE TABLE "player_activity_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "player_id" UUID NOT NULL,
    "action" "PlayerActivityAction" NOT NULL,
    "items" JSONB NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "player_activity_log_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "player_activity_log_player_id_created_at_idx" ON "player_activity_log"("player_id", "created_at");
CREATE INDEX "player_activity_log_action_created_at_idx" ON "player_activity_log"("action", "created_at");
ALTER TABLE "player_activity_log" ADD CONSTRAINT "player_activity_log_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
