-- Add the audit action for cancelling a stranded manufacturing job.
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'MANUFACTURING_JOB_CANCEL';

-- CreateTable
CREATE TABLE "rate_limit_bucket" (
    "key" VARCHAR(200) NOT NULL,
    "count" INTEGER NOT NULL,
    "reset_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "rate_limit_bucket_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "rate_limit_bucket_reset_at_idx" ON "rate_limit_bucket"("reset_at");

-- CreateTable
CREATE TABLE "auth_failure_lockout" (
    "key" VARCHAR(200) NOT NULL,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "auth_failure_lockout_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "auth_failure_lockout_locked_until_idx" ON "auth_failure_lockout"("locked_until");
