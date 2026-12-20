ALTER TABLE nutrition_settings ADD COLUMN body_weight_kg REAL NOT NULL DEFAULT 60.45;
--> statement-breakpoint
ALTER TABLE nutrition_settings ADD COLUMN protein_override INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE nutrition_phases ADD COLUMN protein_override INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
INSERT OR IGNORE INTO nutrition_settings (id, kcal_target, protein_target_g, body_weight_kg, protein_override, updated_at)
VALUES (1, 2000, 121, 60.45, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
--> statement-breakpoint
UPDATE nutrition_settings
SET protein_target_g = CAST(ROUND(body_weight_kg * 2.0) AS INTEGER)
WHERE protein_override = 0;
--> statement-breakpoint
UPDATE nutrition_phases
SET protein_target_g = CAST(ROUND((SELECT body_weight_kg FROM nutrition_settings WHERE id = 1) * 2.0) AS INTEGER)
WHERE protein_override = 0;
