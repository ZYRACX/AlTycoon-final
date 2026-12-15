-- CreateEnum
CREATE TYPE "ModerationAction" AS ENUM ('BAN', 'UNBAN');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "ban_reason" TEXT,
ADD COLUMN     "banned_at" TIMESTAMPTZ,
ADD COLUMN     "is_admin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "last_login_at" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "moderation_log" (
    "id" UUID NOT NULL,
    "admin_id" UUID NOT NULL,
    "admin_username" TEXT NOT NULL,
    "target_user_id" UUID NOT NULL,
    "action" "ModerationAction" NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "moderation_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "moderation_log_target_user_id_created_at_idx" ON "moderation_log"("target_user_id", "created_at");
