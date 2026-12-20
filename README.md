# Road to 大隻佬

Bryan's personal gym workout tick-box app, built as a Muse web artifact
(TypeScript space).

## What it does

- 4-day Upper/Lower split (Upper A, Lower A, Upper B, Lower B) with a
  per-set tick-box checklist, per-set weight editing, reps entry, rest
  times and a rest timer
- Exercise pictures with one-tap in-app demo videos and Cantonese form cues
- Dated workout history browsable by day, week and month — a new week
  starts fresh without deleting past sessions
- Nutrition tracking (kcal, protein, carbs, fat) split into
  早餐 / 午餐 / 晚餐 / 小食 (breakfast / lunch / dinner / snack), each meal
  with its own subtotal, against daily targets
- Goal phases （身體重組 body recomposition, then 增肌 lean bulk) with
  editable dates and targets; the daily target switches automatically when
  a phase begins, and the protein target is body weight x 2.0 g/kg unless
  overridden
- MyFitnessPal-style food search with live suggestions (recent/frequent
  foods first, then a built-in database in `client/src/foodDatabase.ts`),
  serving/gram adjustment and ingredients where known
- Camera-or-upload food-photo scanning with quick chips and a free-text
  note (e.g. only ate part of the table, skin removed) applied on top of
  the picture analysis; every estimate is reviewed and confirmed before
  logging
- Progressive-overload next-weight suggestions based on reps achieved and
  a 太輕 / 啱啱好 / 太重 (too light / just right / too heavy) rating

## Layout

- `client/src/` — React client (`App.tsx`, `Nutrition.tsx`, theme,
  exercise image/video data)
- `server/src/` — typed server actions (`actions.ts`) and Drizzle schema
  (`schema.ts`)
- `drizzle/` — SQL migrations
- `space.json` — artifact metadata

## Notes

- This is a private personal project. All rights reserved; no license is
  granted for reuse.
- Personal data is not in this repository: workout/nutrition history lives
  in the app's own database, which is not committed here.
- Exercise photos (`client/src/assets/exercises/*.jpg`, imported by
  `client/src/exerciseImages.ts`) are binary assets kept with the running
  app and are not included in this source snapshot.
- The app runs inside the Muse shell, which provides the
  `@hatch/space-sdk` runtime, database and model inference used by the
  server actions.
