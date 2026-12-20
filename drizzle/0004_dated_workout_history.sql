ALTER TABLE set_progress ADD COLUMN session_date TEXT;
--> statement-breakpoint
ALTER TABLE set_progress ADD COLUMN weight_is_custom INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
UPDATE set_progress SET session_date = '2026-12-21' WHERE day_key = 'upper-a' AND session_date IS NULL;
--> statement-breakpoint
UPDATE set_progress SET session_date = '2026-12-22' WHERE day_key = 'lower-a' AND session_date IS NULL;
--> statement-breakpoint
UPDATE set_progress SET session_date = '2026-12-24' WHERE day_key = 'upper-b' AND session_date IS NULL;
--> statement-breakpoint
UPDATE set_progress SET session_date = '2026-12-27' WHERE day_key = 'lower-b' AND session_date IS NULL;
--> statement-breakpoint
DROP INDEX set_progress_unique;
--> statement-breakpoint
CREATE UNIQUE INDEX set_progress_unique ON set_progress (session_date, day_key, exercise_key, set_index);
--> statement-breakpoint
CREATE TABLE workout_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_date TEXT NOT NULL,
  day_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  finished_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX workout_sessions_unique ON workout_sessions (session_date, day_key);
