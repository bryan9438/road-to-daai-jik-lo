import { integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// One row per set Bryan has ticked, entered reps for, or set his own weight
// on, for one dated workout session (sessionDate is his local YYYY-MM-DD).
// The workout plan itself (exercises, target sets/reps, starting weights)
// lives in actions.ts; this table is his permanent history, one dated
// session after another, so a new week starts fresh without deleting the
// old one. weightKg is per set: when weightIsCustom is 1 Bryan changed that
// one set himself (e.g. dropping the last set from 18 kg to 16 kg); when 0
// it is a snapshot of the weight in effect when he ticked the set, kept so
// history stays accurate even if defaults change later.
//
// Rows created before dated history existed (20 Dec 2026, for the week
// starting Mon 21 Dec) were assigned to that week's scheduled dates by
// migration 0004: Upper A 21/12, Lower A 22/12, Upper B 24/12, and Lower B
// 27/12 (moved from Sat 26/12, when the gym is closed).
export const setProgress = sqliteTable(
  "set_progress",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionDate: text("session_date"),
    dayKey: text("day_key").notNull(),
    exerciseKey: text("exercise_key").notNull(),
    setIndex: integer("set_index").notNull(),
    done: integer("done").notNull().default(0),
    reps: integer("reps"),
    weightKg: real("weight_kg"),
    weightIsCustom: integer("weight_is_custom").notNull().default(1),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("set_progress_unique").on(
      table.sessionDate,
      table.dayKey,
      table.exerciseKey,
      table.setIndex,
    ),
  ],
);

// One row per dated session Bryan has finished (or reopened). Sessions he
// has only ticked sets in have no row here yet and count as still active;
// history is derived from set_progress joined with this table's status.
export const workoutSessions = sqliteTable(
  "workout_sessions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionDate: text("session_date").notNull(),
    dayKey: text("day_key").notNull(),
    status: text("status", { enum: ["active", "finished"] })
      .notNull()
      .default("active"),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("workout_sessions_unique").on(table.sessionDate, table.dayKey),
  ],
);

// How an exercise felt on a dated session (太輕 / 啱啱好 / 太重), tapped
// after finishing the exercise. Feeds the progressive-overload suggestion
// for the next time the exercise is done.
export const exerciseEffort = sqliteTable(
  "exercise_effort",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionDate: text("session_date").notNull(),
    dayKey: text("day_key").notNull(),
    exerciseKey: text("exercise_key").notNull(),
    effort: text("effort", { enum: ["light", "good", "heavy"] }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("exercise_effort_unique").on(
      table.sessionDate,
      table.dayKey,
      table.exerciseKey,
    ),
  ],
);

// A next-time weight Bryan accepted (or overrode) from the progressive-
// overload suggestion, per set. basedOnDate is the session the suggestion
// came from; the weight carries into the next session of that exercise
// after that date, then the weights he actually used take over again.
export const acceptedNextWeights = sqliteTable(
  "accepted_next_weights",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    dayKey: text("day_key").notNull(),
    exerciseKey: text("exercise_key").notNull(),
    setIndex: integer("set_index").notNull(),
    weightKg: real("weight_kg").notNull(),
    basedOnDate: text("based_on_date").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("accepted_next_weights_unique").on(
      table.dayKey,
      table.exerciseKey,
      table.setIndex,
    ),
  ],
);

// One food Bryan logged on one local date. amountLabel is free text as he
// entered it ("200g", "1 碗", "1 serving"); source is manual entry or a
// photo estimate he reviewed and confirmed (never logged silently).
export const nutritionEntries = sqliteTable("nutrition_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  entryDate: text("entry_date").notNull(),
  name: text("name").notNull(),
  amountLabel: text("amount_label").notNull().default(""),
  kcal: real("kcal").notNull(),
  proteinG: real("protein_g").notNull(),
  carbsG: real("carbs_g").notNull(),
  fatG: real("fat_g").notNull(),
  source: text("source", { enum: ["manual", "photo"] })
    .notNull()
    .default("manual"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Bryan's daily nutrition targets (single row, id = 1). Starts at his
// body-recomposition targets, 2,000 kcal and 110 g protein a day; he can
// raise them later for bulking.
export const nutritionSettings = sqliteTable("nutrition_settings", {
  id: integer("id").primaryKey(),
  kcalTarget: real("kcal_target").notNull().default(2000),
  proteinTargetG: real("protein_target_g").notNull().default(110),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Bryan's own default weight for an exercise when it differs from the plan's
// starting weight (e.g. the machine has no 27.5 kg plate, or a trial weight
// settles). Applies to every future session until changed; past sessions
// keep their snapshotted per-set weights.
export const weightOverrides = sqliteTable(
  "weight_overrides",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    dayKey: text("day_key").notNull(),
    exerciseKey: text("exercise_key").notNull(),
    groupKey: text("group_key").notNull(),
    weightKg: real("weight_kg").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("weight_overrides_unique").on(table.dayKey, table.exerciseKey, table.groupKey),
  ],
);
