CREATE TABLE exercise_effort (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_date TEXT NOT NULL,
  day_key TEXT NOT NULL,
  exercise_key TEXT NOT NULL,
  effort TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX exercise_effort_unique ON exercise_effort (session_date, day_key, exercise_key);
--> statement-breakpoint
CREATE TABLE accepted_next_weights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day_key TEXT NOT NULL,
  exercise_key TEXT NOT NULL,
  set_index INTEGER NOT NULL,
  weight_kg REAL NOT NULL,
  based_on_date TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX accepted_next_weights_unique ON accepted_next_weights (day_key, exercise_key, set_index);
--> statement-breakpoint
CREATE TABLE nutrition_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_date TEXT NOT NULL,
  name TEXT NOT NULL,
  amount_label TEXT NOT NULL DEFAULT '',
  kcal REAL NOT NULL,
  protein_g REAL NOT NULL,
  carbs_g REAL NOT NULL,
  fat_g REAL NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE nutrition_settings (
  id INTEGER PRIMARY KEY,
  kcal_target REAL NOT NULL DEFAULT 2000,
  protein_target_g REAL NOT NULL DEFAULT 110,
  updated_at INTEGER NOT NULL
);
