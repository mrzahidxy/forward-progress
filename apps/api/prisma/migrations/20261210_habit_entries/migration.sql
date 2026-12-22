CREATE TYPE "habit_entry_status" AS ENUM ('completed', 'skipped');

CREATE TABLE "habit_entries" (
    "habit_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "status" "habit_entry_status" NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "habit_entries_pkey" PRIMARY KEY ("habit_id", "date"),
    CONSTRAINT "habit_entries_habit_id_habits_id_fk" FOREIGN KEY ("habit_id") REFERENCES "habits"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
