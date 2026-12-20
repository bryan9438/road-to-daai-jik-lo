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

// One food Bryan logged on one local date, under one meal of the day
// (早餐 breakfast / 午餐 lunch / 晚餐 dinner / 小食 snack). amountLabel is
// free text as he entered it ("200g", "1 碗", "1 serving"); source is
// manual entry or a photo estimate he reviewed and confirmed (never logged
// silently). Entries logged before meals existed were assigned by the hour
// they were created (migration 0006); Bryan can move any entry by editing it.
export const nutritionEntries = sqliteTable("nutrition_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  entryDate: text("entry_date").notNull(),
  meal: text("meal", { enum: ["breakfast", "lunch", "dinner", "snack"] })
    .notNull()
    .default("snack"),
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

// Bryan's current body weight (single row, id = 1), plus a legacy copy of
// the daily kcal/protein target. The target actually shown comes from the
// goal phase in effect on the date being viewed (see nutritionPhases) and
// switches automatically by date; protein is body weight x 2.0 g/kg
// (60.45 kg -> 121 g) unless overridden for that phase.
export const nutritionSettings = sqliteTable("nutrition_settings", {
  id: integer("id").primaryKey(),
  kcalTarget: real("kcal_target").notNull().default(2000),
  proteinTargetG: real("protein_target_g").notNull().default(121),
  bodyWeightKg: real("body_weight_kg").notNull().default(60.45),
  proteinOverride: integer("protein_override").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Bryan's goal phases, shown as a timeline in 飲食: 身體重組 (body
// recomposition) until 5 Feb 2027 at 2,000 kcal, then 增肌
// (lean bulk) from 6 Feb 2027 at 2,200 kcal. Protein in both
// phases is body weight x 2.0 g/kg unless Bryan overrides it per phase.
// Dates and targets are editable, and the daily target switches to a
// phase automatically when its dates arrive (Bryan asked for no manual
// 用呢個目標/confirm step on 20 Dec 2026). targetApplied/promptDismissed
// are legacy columns from the old confirm flow, kept to avoid a migration
// and no longer read. The recomp start date defaults to 6 Dec 2026, his
// body-composition report date, and he can change it. Bulk end date is
// open-ended until he sets one.
export const nutritionPhases = sqliteTable("nutrition_phases", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  phaseKey: text("phase_key", { enum: ["recomp", "bulk"] }).notNull().unique(),
  name: text("name").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date"),
  kcalTarget: real("kcal_target").notNull(),
  proteinTargetG: real("protein_target_g").notNull(),
  /** 1 when Bryan set this phase's protein by hand instead of weight x 2.0. */
  proteinOverride: integer("protein_override").notNull().default(0),
  targetApplied: integer("target_applied").notNull().default(0),
  promptDismissed: integer("prompt_dismissed").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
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
