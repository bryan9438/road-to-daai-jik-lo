CREATE TABLE nutrition_phases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phase_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT,
  kcal_target REAL NOT NULL,
  protein_target_g REAL NOT NULL,
  target_applied INTEGER NOT NULL DEFAULT 0,
  prompt_dismissed INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO nutrition_phases (phase_key, name, start_date, end_date, kcal_target, protein_target_g, target_applied, prompt_dismissed, sort_order, updated_at)
VALUES ('recomp', '身體重組', '2026-12-06', '2027-02-05', 2000, 110, 1, 0, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
--> statement-breakpoint
INSERT INTO nutrition_phases (phase_key, name, start_date, end_date, kcal_target, protein_target_g, target_applied, prompt_dismissed, sort_order, updated_at)
VALUES ('bulk', '增肌', '2027-02-06', NULL, 2200, 110, 0, 0, 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
