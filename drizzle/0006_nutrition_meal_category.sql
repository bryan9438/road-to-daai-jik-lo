ALTER TABLE nutrition_entries ADD COLUMN meal TEXT NOT NULL DEFAULT 'snack';
--> statement-breakpoint
UPDATE nutrition_entries SET meal = CASE
  WHEN CAST(strftime('%H', created_at / 1000, 'unixepoch') AS INTEGER) BETWEEN 5 AND 10 THEN 'breakfast'
  WHEN CAST(strftime('%H', created_at / 1000, 'unixepoch') AS INTEGER) BETWEEN 11 AND 15 THEN 'lunch'
  WHEN CAST(strftime('%H', created_at / 1000, 'unixepoch') AS INTEGER) BETWEEN 17 AND 21 THEN 'dinner'
  ELSE 'snack'
END;
