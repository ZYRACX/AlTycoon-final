-- CreateTable
CREATE TABLE "manufacturing_job" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "input_item_id" VARCHAR(64) NOT NULL,
    "input_quantity" INTEGER NOT NULL,
    "output_item_id" VARCHAR(64) NOT NULL,
    "output_quantity" INTEGER NOT NULL,
    "byproduct_item_id" VARCHAR(64),
    "byproduct_chance_percent" INTEGER NOT NULL,
    "byproduct_quantity" INTEGER NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL,
    "ready_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "manufacturing_job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "manufacturing_job_player_id_key" ON "manufacturing_job"("player_id");

-- CreateIndex
CREATE INDEX "manufacturing_job_ready_at_idx" ON "manufacturing_job"("ready_at");

-- AddForeignKey
ALTER TABLE "manufacturing_job" ADD CONSTRAINT "manufacturing_job_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manufacturing_job" ADD CONSTRAINT "manufacturing_job_input_item_id_fkey" FOREIGN KEY ("input_item_id") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manufacturing_job" ADD CONSTRAINT "manufacturing_job_output_item_id_fkey" FOREIGN KEY ("output_item_id") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manufacturing_job" ADD CONSTRAINT "manufacturing_job_byproduct_item_id_fkey" FOREIGN KEY ("byproduct_item_id") REFERENCES "item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed the editable manufacturing recipe. ON CONFLICT keeps admin edits.
INSERT INTO "game_config" ("id", "key", "value", "updated_at") VALUES
  (gen_random_uuid(), 'manufacturing_config', '{"durationSeconds":60,"ironOreCost":1,"pureIronOutput":1,"byproductItemId":"coal","byproductChancePercent":25,"byproductQuantity":1}'::jsonb, NOW())
ON CONFLICT ("key") DO NOTHING;
