DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE set_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day_key TEXT NOT NULL,
  exercise_key TEXT NOT NULL,
  set_index INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  reps INTEGER,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX set_progress_unique ON set_progress (day_key, exercise_key, set_index);
--> statement-breakpoint
CREATE TABLE weight_overrides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day_key TEXT NOT NULL,
  exercise_key TEXT NOT NULL,
  group_key TEXT NOT NULL,
  weight_kg REAL NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX weight_overrides_unique ON weight_overrides (day_key, exercise_key, group_key);
