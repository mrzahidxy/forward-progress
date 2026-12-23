CREATE TYPE "habit_status" AS ENUM ('active', 'paused', 'archived');

ALTER TABLE "habits" ADD COLUMN "status" "habit_status" NOT NULL DEFAULT 'active';
