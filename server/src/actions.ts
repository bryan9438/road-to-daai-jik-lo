// Actions for Bryan's gym tick-box.
//
// The 4-day Upper/Lower plan (exercises, target sets/reps, starting weights)
// is fixed content agreed with Bryan on 20 Dec 2026, so it lives here as a
// constant. The database stores what he does in the gym as permanent dated
// history: every session is keyed by its local date (YYYY-MM-DD), so moving
// to a new week starts a fresh checklist while past sessions stay saved for
// the Day / Week / Month history view. A session he finishes is archived
// (locked until reopened); the next occurrence starts unticked, carrying
// forward the weights he last used.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, eq } from "drizzle-orm";
import * as schema from "./schema";

type WeightGroup = {
  key: string;
  /** e.g. "第 1–2 組" when an exercise uses two weights; "" for a single weight. */
  label: string;
  /** Starting weight in kg; null when Bryan picks it himself (trial) or bodyweight. */
  weightKg: number | null;
  perHand: boolean;
  trial: boolean;
  bodyweight: boolean;
};

type PlanSet = {
  targetLabel: string;
  /** Lower end of the rep/second target; the stepper starts here. */
  targetMin: number;
  /** Upper end of the rep/second target, for progressive overload. */
  targetMax: number;
  groupKey: string;
};

type PlanExercise = {
  key: string;
  name: string;
  cantonese: string;
  targetLabel: string;
  unit: "reps" | "seconds";
  weightGroups: WeightGroup[];
  sets: PlanSet[];
};

type PlanDay = {
  key: string;
  name: string;
  weekday: string;
  focus: string;
  exercises: PlanExercise[];
};

function group(
  weightKg: number | null,
  opts: Partial<Omit<WeightGroup, "weightKg">> = {},
): WeightGroup {
  return {
    key: "main",
    label: "",
    weightKg,
    perHand: false,
    trial: false,
    bodyweight: false,
    ...opts,
  };
}

function sets(count: number, targetLabel: string, targetMin: number, groupKey = "main"): PlanSet[] {
  // Labels look like "10 下", "8–10 下" or "30–45 秒"; the last number is
  // the top of the target range.
  const numbers = targetLabel.match(/\d+/g)?.map(Number) ?? [targetMin];
  const targetMax = numbers[numbers.length - 1] ?? targetMin;
  return Array.from({ length: count }, () => ({ targetLabel, targetMin, targetMax, groupKey }));
}

const PLAN: PlanDay[] = [
  {
    key: "upper-a",
    name: "Upper A",
    weekday: "星期一",
    focus: "胸 · 背 · 膊 · 手臂",
    exercises: [
      {
        key: "incline-db-press",
        name: "Incline Dumbbell Press",
        cantonese: "上斜啞鈴推胸",
        targetLabel: "3 組 × 10 下",
        unit: "reps",
        weightGroups: [group(18, { perHand: true })],
        sets: sets(3, "10 下", 10),
      },
      {
        key: "chest-press-machine",
        name: "Chest Press Machine",
        cantonese: "坐姿推胸機",
        targetLabel: "4 組 × 8–10 下",
        unit: "reps",
        weightGroups: [group(27.5)],
        sets: sets(4, "8–10 下", 8),
      },
      {
        key: "wide-lat-pulldown",
        name: "Wide Lat Pulldown",
        cantonese: "闊握高位下拉",
        targetLabel: "4 組 × 8–10 下",
        unit: "reps",
        weightGroups: [group(39)],
        sets: sets(4, "8–10 下", 8),
      },
      {
        key: "seated-cable-row",
        name: "Seated Cable Row",
        cantonese: "坐姿繩索划船",
        targetLabel: "3 組 × 10–12 下",
        unit: "reps",
        weightGroups: [group(27)],
        sets: sets(3, "10–12 下", 10),
      },
      {
        key: "lateral-raise",
        name: "Lateral Raise",
        cantonese: "啞鈴側平舉",
        targetLabel: "4 組",
        unit: "reps",
        weightGroups: [
          group(8, { key: "heavy", label: "第 1–2 組", perHand: true }),
          group(6, { key: "light", label: "第 3–4 組", perHand: true }),
        ],
        sets: [
          ...sets(2, "10–12 下", 10, "heavy"),
          ...sets(2, "12–15 下", 12, "light"),
        ],
      },
      {
        key: "triceps-pushdown",
        name: "Triceps Pushdown",
        cantonese: "繩索三頭下壓",
        targetLabel: "3 組 × 12 下",
        unit: "reps",
        weightGroups: [group(21)],
        sets: sets(3, "12 下", 12),
      },
      {
        key: "preacher-curl",
        name: "Preacher Curl",
        cantonese: "牧師椅彎舉",
        targetLabel: "3 組 × 10–11 下",
        unit: "reps",
        weightGroups: [group(27)],
        sets: sets(3, "10–11 下", 10),
      },
    ],
  },
  {
    key: "lower-a",
    name: "Lower A",
    weekday: "星期二",
    focus: "腳 · 小腿 · 腹",
    exercises: [
      {
        key: "leg-press",
        name: "Leg Press",
        cantonese: "腿推機",
        targetLabel: "3 組 × 10–12 下",
        unit: "reps",
        weightGroups: [group(59)],
        sets: sets(3, "10–12 下", 10),
      },
      {
        key: "goblet-squat",
        name: "Goblet Squat",
        cantonese: "高腳杯深蹲",
        targetLabel: "2 組 × 10 下",
        unit: "reps",
        weightGroups: [group(28)],
        sets: sets(2, "10 下", 10),
      },
      {
        key: "seated-leg-curl",
        name: "Seated Leg Curl",
        cantonese: "坐姿腿彎舉",
        targetLabel: "3 組 × 10–12 下",
        unit: "reps",
        weightGroups: [group(25)],
        sets: sets(3, "10–12 下", 10),
      },
      {
        key: "leg-extension",
        name: "Leg Extension",
        cantonese: "坐姿腿伸展",
        targetLabel: "2 組 × 10–12 下",
        unit: "reps",
        weightGroups: [group(32)],
        sets: sets(2, "10–12 下", 10),
      },
      {
        key: "calf-raise",
        name: "Calf Raise",
        cantonese: "提踵練小腿",
        targetLabel: "3 組 × 12–15 下",
        unit: "reps",
        weightGroups: [group(30)],
        sets: sets(3, "12–15 下", 12),
      },
      {
        key: "captains-chair-leg-raise",
        name: "Captain's Chair Leg Raise",
        cantonese: "懸垂舉腿",
        targetLabel: "3 組 × 10–15 下",
        unit: "reps",
        weightGroups: [group(null, { bodyweight: true })],
        sets: sets(3, "10–15 下", 10),
      },
    ],
  },
  {
    key: "upper-b",
    name: "Upper B",
    weekday: "星期四",
    focus: "膊 · 胸 · 背 · 手臂",
    exercises: [
      {
        key: "machine-shoulder-press",
        name: "Seated Machine Shoulder Press",
        cantonese: "坐姿推膊機",
        targetLabel: "4 組 × 8–10 下",
        unit: "reps",
        weightGroups: [group(35, { trial: true })],
        sets: sets(4, "8–10 下", 8),
      },
      {
        key: "incline-chest-press",
        name: "Incline Chest Press",
        cantonese: "上斜推胸機",
        targetLabel: "3 組 × 8–12 下",
        unit: "reps",
        weightGroups: [group(25)],
        sets: sets(3, "8–12 下", 8),
      },
      {
        key: "close-grip-lat-pulldown",
        name: "Close-Grip Lat Pulldown",
        cantonese: "窄握高位下拉",
        targetLabel: "3 組 × 8–10 下",
        unit: "reps",
        weightGroups: [group(39)],
        sets: sets(3, "8–10 下", 8),
      },
      {
        key: "seated-shoulder-fly",
        name: "Seated Shoulder Fly",
        cantonese: "坐姿飛膊",
        targetLabel: "4 組 × 12–15 下",
        unit: "reps",
        weightGroups: [group(20, { trial: true })],
        sets: sets(4, "12–15 下", 12),
      },
      {
        key: "face-pull",
        name: "Face Pull",
        cantonese: "面拉",
        targetLabel: "3 組 × 12–15 下",
        unit: "reps",
        weightGroups: [group(15, { trial: true })],
        sets: sets(3, "12–15 下", 12),
      },
      {
        key: "rope-hammer-curl",
        name: "Rope Hammer Curl",
        cantonese: "繩索錘式彎舉",
        targetLabel: "3 組 × 12 下",
        unit: "reps",
        weightGroups: [group(17)],
        sets: sets(3, "12 下", 12),
      },
      {
        key: "overhead-cable-extension",
        name: "Overhead Cable Extension",
        cantonese: "過頭繩索伸展",
        targetLabel: "3 組 × 12 下",
        unit: "reps",
        weightGroups: [group(17)],
        sets: sets(3, "12 下", 12),
      },
      {
        key: "machine-dip",
        name: "Machine Dip",
        cantonese: "坐姿撐體機",
        targetLabel: "2 組 × 8–12 下",
        unit: "reps",
        weightGroups: [group(null, { trial: true })],
        sets: sets(2, "8–12 下", 8),
      },
    ],
  },
  {
    key: "lower-b",
    name: "Lower B",
    weekday: "星期六",
    focus: "腳 · 小腿 · 核心",
    exercises: [
      {
        key: "leg-press",
        name: "Leg Press",
        cantonese: "腿推機",
        targetLabel: "3 組 × 10–12 下",
        unit: "reps",
        weightGroups: [group(59)],
        sets: sets(3, "10–12 下", 10),
      },
      {
        key: "seated-leg-curl",
        name: "Seated Leg Curl",
        cantonese: "坐姿腿彎舉",
        targetLabel: "3 組 × 10–12 下",
        unit: "reps",
        weightGroups: [group(25)],
        sets: sets(3, "10–12 下", 10),
      },
      {
        key: "leg-extension",
        name: "Leg Extension",
        cantonese: "坐姿腿伸展",
        targetLabel: "3 組 × 10–12 下",
        unit: "reps",
        weightGroups: [group(32)],
        sets: sets(3, "10–12 下", 10),
      },
      {
        key: "hip-abduction",
        name: "Hip Abduction",
        cantonese: "髖外展機",
        targetLabel: "2 組 × 12–15 下",
        unit: "reps",
        weightGroups: [group(25, { trial: true })],
        sets: sets(2, "12–15 下", 12),
      },
      {
        key: "calf-raise",
        name: "Calf Raise",
        cantonese: "提踵練小腿",
        targetLabel: "3 組 × 12–15 下",
        unit: "reps",
        weightGroups: [group(30)],
        sets: sets(3, "12–15 下", 12),
      },
      {
        key: "plank",
        name: "Plank",
        cantonese: "平板支撐",
        targetLabel: "3 組 × 30–45 秒",
        unit: "seconds",
        weightGroups: [group(null, { bodyweight: true })],
        sets: sets(3, "30–45 秒", 30),
      },
    ],
  },
];

/**
 * Recommended rest between sets, by exercise key. Compound lifts 2–3 minutes
 * (timer starts at 2:00, +30s to extend), machine/isolation work 60–90
 * seconds (timer starts at 1:30), arms, lateral raises, plank and captain's
 * chair 60 seconds.
 */
const REST: Record<string, { seconds: number; label: string }> = {
  "incline-db-press": { seconds: 120, label: "2–3 分鐘" },
  "chest-press-machine": { seconds: 90, label: "60–90 秒" },
  "wide-lat-pulldown": { seconds: 120, label: "2–3 分鐘" },
  "seated-cable-row": { seconds: 120, label: "2–3 分鐘" },
  "lateral-raise": { seconds: 60, label: "60 秒" },
  "triceps-pushdown": { seconds: 60, label: "60 秒" },
  "preacher-curl": { seconds: 60, label: "60 秒" },
  "leg-press": { seconds: 120, label: "2–3 分鐘" },
  "goblet-squat": { seconds: 120, label: "2–3 分鐘" },
  "seated-leg-curl": { seconds: 90, label: "60–90 秒" },
  "leg-extension": { seconds: 90, label: "60–90 秒" },
  "calf-raise": { seconds: 60, label: "60 秒" },
  "captains-chair-leg-raise": { seconds: 60, label: "60 秒" },
  "machine-shoulder-press": { seconds: 120, label: "2–3 分鐘" },
  "incline-chest-press": { seconds: 90, label: "60–90 秒" },
  "close-grip-lat-pulldown": { seconds: 120, label: "2–3 分鐘" },
  "seated-shoulder-fly": { seconds: 60, label: "60 秒" },
  "face-pull": { seconds: 60, label: "60 秒" },
  "rope-hammer-curl": { seconds: 60, label: "60 秒" },
  "overhead-cable-extension": { seconds: 60, label: "60 秒" },
  "machine-dip": { seconds: 90, label: "60–90 秒" },
  "hip-abduction": { seconds: 90, label: "60–90 秒" },
  plank: { seconds: 60, label: "60 秒" },
};

/**
 * Smallest sensible weight step per exercise, for progressive-overload
 * suggestions: about 1–2 kg for dumbbells/cables, 2.5 kg for machines.
 * No 1RM anywhere — suggestions come from reps vs the target range and
 * Bryan's 太輕 / 啱啱好 / 太重 tap.
 */
const STEP_KG: Record<string, number> = {
  "incline-db-press": 1,
  "chest-press-machine": 2.5,
  "wide-lat-pulldown": 2.5,
  "seated-cable-row": 2.5,
  "lateral-raise": 1,
  "triceps-pushdown": 1,
  "preacher-curl": 2.5,
  "leg-press": 2.5,
  "goblet-squat": 2,
  "seated-leg-curl": 2.5,
  "leg-extension": 2.5,
  "calf-raise": 2.5,
  "captains-chair-leg-raise": 0,
  "machine-shoulder-press": 2.5,
  "incline-chest-press": 2.5,
  "close-grip-lat-pulldown": 2.5,
  "seated-shoulder-fly": 2.5,
  "face-pull": 1,
  "rope-hammer-curl": 1,
  "overhead-cable-extension": 1,
  "machine-dip": 2.5,
  "hip-abduction": 2.5,
  plank: 0,
};

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式唔啱，重新整理再試。");

const weightGroupSchema = z.object({
  key: z.string(),
  label: z.string(),
  /** Starting weight for this session: last used, else Bryan's saved
   * default, else the plan's. */
  weightKg: z.number().nullable(),
  /** The plan's starting weight. */
  planWeightKg: z.number().nullable(),
  isOverride: z.boolean(),
  perHand: z.boolean(),
  trial: z.boolean(),
  bodyweight: z.boolean(),
});

const setSchema = z.object({
  index: z.number(),
  targetLabel: z.string(),
  targetMin: z.number(),
  groupKey: z.string(),
  done: z.boolean(),
  reps: z.number().nullable(),
  /** Effective weight for this one set on this date. */
  weightKg: z.number().nullable(),
  /** The weight this set falls back to (last used / saved default / plan). */
  defaultWeightKg: z.number().nullable(),
  /** True when Bryan set this set's weight himself. */
  hasWeightOverride: z.boolean(),
});

const suggestionSchema = z.object({
  kind: z.enum(["increase", "maintain", "reduce"]),
  /** Simple Cantonese reason, shown next to 下次建議. */
  reason: z.string(),
  basedOnDate: z.string(),
  /** True when Bryan already accepted this weight for the coming session. */
  accepted: z.boolean(),
  groups: z.array(
    z.object({
      groupKey: z.string(),
      label: z.string(),
      perHand: z.boolean(),
      bodyweight: z.boolean(),
      currentWeightKg: z.number().nullable(),
      /** Suggested weight for every set in this group; null for bodyweight. */
      weightKg: z.number().nullable(),
      setIndexes: z.array(z.number()),
    }),
  ),
});

const exerciseSchema = z.object({
  key: z.string(),
  name: z.string(),
  cantonese: z.string(),
  targetLabel: z.string(),
  unit: z.enum(["reps", "seconds"]),
  /** Recommended rest between sets: timer length and display label. */
  restSeconds: z.number(),
  restLabel: z.string(),
  weightGroups: z.array(weightGroupSchema),
  sets: z.array(setSchema),
  /** 太輕 / 啱啱好 / 太重 tap for this dated session, if given. */
  effort: z.enum(["light", "good", "heavy"]).nullable(),
  /** Progressive-overload suggestion for next time, once every set here
   * is ticked; null before that. */
  nextSuggestion: suggestionSchema.nullable(),
  /** Suggestion carried from the last time he did this exercise, shown
   * before he starts this session so he can accept or override it. */
  priorSuggestion: suggestionSchema.nullable(),
});

const stateResponse = z.object({
  days: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      weekday: z.string(),
      focus: z.string(),
      /** Local date (YYYY-MM-DD) of this occurrence of the workout. */
      date: z.string(),
      status: z.enum(["active", "finished"]),
      exercises: z.array(exerciseSchema),
    }),
  ),
});

type StateResponse = z.infer<typeof stateResponse>;
type ProgressRow = typeof schema.setProgress.$inferSelect;

function findDay(dayKey: string): PlanDay {
  const day = PLAN.find((d) => d.key === dayKey);
  if (!day) throw new Error("搵唔到呢一日，重新整理再試。");
  return day;
}

function findExercise(
  dayKey: string,
  exerciseKey: string,
): { day: PlanDay; exercise: PlanExercise } {
  const day = findDay(dayKey);
  const exercise = day.exercises.find((e) => e.key === exerciseKey);
  if (!exercise) throw new Error("搵唔到呢個動作，重新整理再試。");
  return { day, exercise };
}

type LoadedData = {
  progress: ProgressRow[];
  /** `${date}|${dayKey}|${exerciseKey}|${setIndex}` -> row */
  progressByKey: Map<string, ProgressRow>;
  /** `${dayKey}|${exerciseKey}|${groupKey}` -> saved default weight */
  overrideByKey: Map<string, number>;
  /** `${date}|${dayKey}` -> status */
  statusByKey: Map<string, "active" | "finished">;
  /** `${date}|${dayKey}|${exerciseKey}` -> effort tap */
  effortByKey: Map<string, "light" | "good" | "heavy">;
  accepted: (typeof schema.acceptedNextWeights.$inferSelect)[];
};

async function loadData(ctx: Ctx): Promise<LoadedData> {
  const db = ctx.db<typeof schema>();
  const progress = await db.select().from(schema.setProgress);
  const overrides = await db.select().from(schema.weightOverrides);
  const sessions = await db.select().from(schema.workoutSessions);
  const efforts = await db.select().from(schema.exerciseEffort);
  const accepted = await db.select().from(schema.acceptedNextWeights);
  return {
    progress,
    progressByKey: new Map(
      progress.map((row) => [
        `${row.sessionDate}|${row.dayKey}|${row.exerciseKey}|${row.setIndex}`,
        row,
      ]),
    ),
    overrideByKey: new Map(
      overrides.map((row) => [`${row.dayKey}|${row.exerciseKey}|${row.groupKey}`, row.weightKg]),
    ),
    statusByKey: new Map(
      sessions.map((row) => [`${row.sessionDate}|${row.dayKey}`, row.status]),
    ),
    effortByKey: new Map(
      efforts.map((row) => [
        `${row.sessionDate}|${row.dayKey}|${row.exerciseKey}`,
        row.effort,
      ]),
    ),
    accepted,
  };
}

/**
 * The weight a set starts at on a given date: the weight Bryan last used
 * for that same set on an earlier date (so progression and drop sets carry
 * forward), else his saved exercise default, else the plan weight.
 */
function defaultWeightFor(
  data: LoadedData,
  date: string,
  dayKey: string,
  exercise: PlanExercise,
  setIndex: number,
): number | null {
  const set = exercise.sets[setIndex];
  if (!set) return null;
  // A weight Bryan accepted from the overload suggestion carries into the
  // next session of this exercise after the one it was based on. Once he
  // has trained it again, the weights he actually used take over.
  const acceptedRow = data.accepted.find(
    (row) =>
      row.dayKey === dayKey && row.exerciseKey === exercise.key && row.setIndex === setIndex,
  );
  if (acceptedRow && date > acceptedRow.basedOnDate) {
    const trainedSince = data.progress.some(
      (row) =>
        row.sessionDate !== null &&
        row.sessionDate > acceptedRow.basedOnDate &&
        row.sessionDate < date &&
        row.dayKey === dayKey &&
        row.exerciseKey === exercise.key &&
        row.done === 1,
    );
    if (!trainedSince) return acceptedRow.weightKg;
  }
  let lastDate = "";
  let lastWeight: number | null = null;
  for (const row of data.progress) {
    if (
      row.sessionDate !== null &&
      row.sessionDate < date &&
      row.sessionDate > lastDate &&
      row.dayKey === dayKey &&
      row.exerciseKey === exercise.key &&
      row.setIndex === setIndex &&
      row.weightKg !== null
    ) {
      lastDate = row.sessionDate;
      lastWeight = row.weightKg;
    }
  }
  if (lastWeight !== null) return lastWeight;
  const groupDef = exercise.weightGroups.find((g) => g.key === set.groupKey);
  return (
    data.overrideByKey.get(`${dayKey}|${exercise.key}|${set.groupKey}`) ??
    groupDef?.weightKg ??
    null
  );
}

type Suggestion = z.infer<typeof suggestionSchema>;

function roundHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

/**
 * Progressive-overload suggestion from one dated session's actual per-set
 * weight/reps versus the target range, plus Bryan's effort tap. Top of the
 * range on every set (or 太輕) -> up one small step; inside the range ->
 * maintain and aim +1 rep; missing the bottom on 2+ sets (or 太重) -> down
 * about 5–10% / one step. No 1RM.
 */
function computeSuggestion(
  data: LoadedData,
  date: string,
  dayKey: string,
  exercise: PlanExercise,
  when: "今次" | "上次",
): Suggestion | null {
  const rows = exercise.sets.map((set, index) => ({
    set,
    index,
    row: data.progressByKey.get(`${date}|${dayKey}|${exercise.key}|${index}`),
  }));
  const doneRows = rows.filter((r) => r.row?.done === 1 && r.row.reps !== null);
  if (doneRows.length === 0) return null;
  const effort = data.effortByKey.get(`${date}|${dayKey}|${exercise.key}`) ?? null;
  const allDone = doneRows.length === exercise.sets.length;
  const allAtTop = allDone && doneRows.every((r) => (r.row?.reps ?? 0) >= r.set.targetMax);
  const missedBottom = doneRows.filter((r) => (r.row?.reps ?? 0) < r.set.targetMin).length;
  const unitWord = exercise.unit === "seconds" ? "秒" : "下";

  let kind: Suggestion["kind"];
  let reason: string;
  if (effort === "heavy") {
    kind = "reduce";
    reason = `${when}你話太重，下次減輕少少，姿勢行先。`;
  } else if (effort === "light") {
    kind = "increase";
    reason = `${when}你話太輕，下次加少少。`;
  } else if (allAtTop) {
    kind = "increase";
    reason = `${when}全部組做到目標上限，下次加少少。`;
  } else if (missedBottom >= 2) {
    kind = "reduce";
    reason = `${when}有 ${missedBottom} 組未到目標下限，下次減輕少少。`;
  } else {
    kind = "maintain";
    reason =
      exercise.unit === "seconds"
        ? `${when}喺目標範圍入面，下次維持，試每組加5秒。`
        : `${when}喺目標範圍入面，維持重量，下次試每組加1${unitWord}。`;
  }

  const step = STEP_KG[exercise.key] ?? 2.5;
  const groups = exercise.weightGroups.map((groupDef) => {
    const setIndexes = exercise.sets
      .map((set, index) => ({ set, index }))
      .filter(({ set }) => set.groupKey === groupDef.key)
      .map(({ index }) => index);
    const firstIndex = setIndexes[0] ?? 0;
    const recorded = rows[firstIndex]?.row?.weightKg ?? null;
    const currentWeightKg = groupDef.bodyweight
      ? null
      : (recorded ?? defaultWeightFor(data, date, dayKey, exercise, firstIndex));
    let weightKg: number | null = currentWeightKg;
    if (currentWeightKg !== null) {
      if (kind === "increase") weightKg = roundHalf(currentWeightKg + step);
      if (kind === "reduce") {
        const cut = Math.max(step, roundHalf(currentWeightKg * 0.075));
        weightKg = Math.max(0, roundHalf(currentWeightKg - cut));
      }
    }
    return {
      groupKey: groupDef.key,
      label: groupDef.label,
      perHand: groupDef.perHand,
      bodyweight: groupDef.bodyweight,
      currentWeightKg,
      weightKg,
      setIndexes,
    };
  });

  // Accepted already? The accepted rows for this exercise were based on
  // this very session.
  const accepted =
    data.accepted.some(
      (row) =>
        row.dayKey === dayKey &&
        row.exerciseKey === exercise.key &&
        row.basedOnDate === date,
    ) && kind !== "maintain";

  return { kind, reason, basedOnDate: date, accepted, groups };
}

/** Latest date before `date` where Bryan ticked a set of this exercise. */
function lastTrainedDate(
  data: LoadedData,
  date: string,
  dayKey: string,
  exerciseKey: string,
): string | null {
  let latest: string | null = null;
  for (const row of data.progress) {
    if (
      row.sessionDate !== null &&
      row.sessionDate < date &&
      row.dayKey === dayKey &&
      row.exerciseKey === exerciseKey &&
      row.done === 1 &&
      (latest === null || row.sessionDate > latest)
    ) {
      latest = row.sessionDate;
    }
  }
  return latest;
}

function buildExercises(
  data: LoadedData,
  date: string,
  day: PlanDay,
): z.infer<typeof exerciseSchema>[] {
  return day.exercises.map((exercise) => {
    const sets = exercise.sets.map((set, index) => {
      const row = data.progressByKey.get(`${date}|${day.key}|${exercise.key}|${index}`);
      const defaultWeightKg = defaultWeightFor(data, date, day.key, exercise, index);
      return {
        index,
        targetLabel: set.targetLabel,
        targetMin: set.targetMin,
        groupKey: set.groupKey,
        done: row?.done === 1,
        reps: row?.reps ?? null,
        weightKg: row?.weightKg ?? defaultWeightKg,
        defaultWeightKg,
        hasWeightOverride: row !== undefined && row.weightKg !== null && row.weightIsCustom === 1,
      };
    });
    return {
      key: exercise.key,
      name: exercise.name,
      cantonese: exercise.cantonese,
      targetLabel: exercise.targetLabel,
      unit: exercise.unit,
      restSeconds: REST[exercise.key]?.seconds ?? 60,
      restLabel: REST[exercise.key]?.label ?? "60 秒",
      weightGroups: exercise.weightGroups.map((g) => {
        const firstSetIndex = exercise.sets.findIndex((s) => s.groupKey === g.key);
        const starting =
          firstSetIndex >= 0
            ? defaultWeightFor(data, date, day.key, exercise, firstSetIndex)
            : (data.overrideByKey.get(`${day.key}|${exercise.key}|${g.key}`) ?? g.weightKg);
        return {
          key: g.key,
          label: g.label,
          weightKg: starting,
          planWeightKg: g.weightKg,
          isOverride: starting !== g.weightKg,
          perHand: g.perHand,
          trial: g.trial,
          bodyweight: g.bodyweight,
        };
      }),
      sets,
      effort: data.effortByKey.get(`${date}|${day.key}|${exercise.key}`) ?? null,
      nextSuggestion: sets.every((set) => set.done)
        ? computeSuggestion(data, date, day.key, exercise, "今次")
        : null,
      priorSuggestion: (() => {
        if (sets.some((set) => set.done)) return null;
        const priorDate = lastTrainedDate(data, date, day.key, exercise.key);
        if (!priorDate) return null;
        const suggestion = computeSuggestion(data, priorDate, day.key, exercise, "上次");
        if (!suggestion) return null;
        // Already accepted for this coming session? Then the starting
        // weights above already carry it; flag it so the UI says so
        // instead of asking again.
        const acceptedForThis = data.accepted.some(
          (row) =>
            row.dayKey === day.key &&
            row.exerciseKey === exercise.key &&
            row.basedOnDate === priorDate,
        );
        return { ...suggestion, accepted: acceptedForThis && suggestion.kind !== "maintain" };
      })(),
    };
  });
}

async function assertEditable(ctx: Ctx, date: string, dayKey: string): Promise<void> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.workoutSessions)
    .where(
      and(
        eq(schema.workoutSessions.sessionDate, date),
        eq(schema.workoutSessions.dayKey, dayKey),
      ),
    );
  if (rows[0]?.status === "finished") {
    throw new Error("呢課已經完成咗，重新打開先可以改。");
  }
}

const okResponse = z.object({ ok: z.literal(true) });
type OkResponse = z.infer<typeof okResponse>;

const sessionRef = {
  date: dateSchema,
  dayKey: z.string().min(1),
};

const setRef = {
  ...sessionRef,
  exerciseKey: z.string().min(1),
  setIndex: z.number().int().min(0).max(20),
};

function checkSetIndex(exercise: PlanExercise, setIndex: number): PlanSet {
  const set = exercise.sets[setIndex];
  if (!set) throw new Error("搵唔到呢一組，重新整理再試。");
  return set;
}

const historySessionSchema = z.object({
  date: z.string(),
  dayKey: z.string(),
  dayName: z.string(),
  status: z.enum(["active", "finished"]),
  setsDone: z.number(),
  setsTotal: z.number(),
  /** Sum of reps on ticked sets (plank seconds not counted). */
  totalReps: z.number(),
  /** Sum of weight x reps on ticked sets, dumbbells counted per hand. */
  totalVolumeKg: z.number(),
});

const historyResponse = z.object({
  sessions: z.array(historySessionSchema),
});

type HistoryResponse = z.infer<typeof historyResponse>;

/** Every dated session Bryan has actually trained in, newest first. */
function buildHistory(data: LoadedData): HistoryResponse {
  const bySession = new Map<string, { date: string; dayKey: string; rows: ProgressRow[] }>();
  for (const row of data.progress) {
    if (row.sessionDate === null) continue;
    const key = `${row.sessionDate}|${row.dayKey}`;
    const entry = bySession.get(key) ?? { date: row.sessionDate, dayKey: row.dayKey, rows: [] };
    entry.rows.push(row);
    bySession.set(key, entry);
  }
  // Finished sessions count even if every tick was later cleared.
  for (const [key, status] of data.statusByKey) {
    if (status !== "finished" || bySession.has(key)) continue;
    const [date = "", dayKey = ""] = key.split("|");
    bySession.set(key, { date, dayKey, rows: [] });
  }

  const sessions: HistoryResponse["sessions"] = [];
  for (const { date, dayKey, rows } of bySession.values()) {
    const day = PLAN.find((d) => d.key === dayKey);
    if (!day) continue;
    const status = data.statusByKey.get(`${date}|${dayKey}`) ?? "active";
    const setsTotal = day.exercises.reduce((sum, e) => sum + e.sets.length, 0);
    let setsDone = 0;
    let totalReps = 0;
    let totalVolumeKg = 0;
    for (const row of rows) {
      if (row.done !== 1) continue;
      const exercise = day.exercises.find((e) => e.key === row.exerciseKey);
      if (!exercise) continue;
      setsDone += 1;
      if (exercise.unit === "reps" && row.reps !== null) {
        totalReps += row.reps;
        const set = exercise.sets[row.setIndex];
        const groupDef = set
          ? exercise.weightGroups.find((g) => g.key === set.groupKey)
          : undefined;
        const weightKg =
          row.weightKg ?? defaultWeightFor(data, date, dayKey, exercise, row.setIndex);
        if (weightKg !== null && groupDef && !groupDef.bodyweight) {
          totalVolumeKg += weightKg * row.reps * (groupDef.perHand ? 2 : 1);
        }
      }
    }
    // Weight-only setup for a future session is not a workout yet.
    if (setsDone === 0 && status !== "finished") continue;
    sessions.push({
      date,
      dayKey,
      dayName: day.name,
      status,
      setsDone,
      setsTotal,
      totalReps,
      totalVolumeKg: Math.round(totalVolumeKg * 10) / 10,
    });
  }
  sessions.sort((a, b) => (a.date === b.date ? a.dayKey.localeCompare(b.dayKey) : b.date.localeCompare(a.date)));
  return { sessions };
}

const nutritionEntryInput = z.object({
  name: z.string().trim().min(1).max(120),
  /** Free text as Bryan entered it: "200g", "1 碗", "1 serving". */
  amountLabel: z.string().max(60),
  kcal: z.number().min(0).max(10000),
  proteinG: z.number().min(0).max(1000),
  carbsG: z.number().min(0).max(1000),
  fatG: z.number().min(0).max(1000),
  source: z.enum(["manual", "photo"]),
  /** Which meal of the day: 早餐 / 午餐 / 晚餐 / 小食. */
  meal: z.enum(["breakfast", "lunch", "dinner", "snack"]),
});

const nutritionEntrySchema = nutritionEntryInput.extend({ id: z.number() });

const nutritionPhaseSchema = z.object({
  key: z.enum(["recomp", "bulk"]),
  name: z.string(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  kcalTarget: z.number(),
  proteinTargetG: z.number(),
  proteinOverride: z.boolean(),
});

const nutritionResponse = z.object({
  date: z.string(),
  targets: z.object({
    kcal: z.number(),
    proteinG: z.number(),
    bodyWeightKg: z.number(),
    proteinOverride: z.boolean(),
    /** Goal phase whose target applies on the requested date (auto by date). */
    phaseKey: z.enum(["recomp", "bulk"]).nullable(),
    phaseName: z.string().nullable(),
  }),
  phases: z.array(nutritionPhaseSchema),
  entries: z.array(nutritionEntrySchema),
  /**
   * Bryan's recent/frequent foods across the whole log (grouped by name,
   * most-logged first, then most recent), so food search can offer them
   * first like MyFitnessPal. Macros/amount are from the latest logging.
   */
  recentFoods: z.array(
    z.object({
      name: z.string(),
      amountLabel: z.string(),
      kcal: z.number(),
      proteinG: z.number(),
      carbsG: z.number(),
      fatG: z.number(),
      count: z.number(),
      lastDate: z.string(),
    }),
  ),
  /** Per-day totals across the whole log, newest first. */
  days: z.array(
    z.object({
      date: z.string(),
      kcal: z.number(),
      proteinG: z.number(),
      carbsG: z.number(),
      fatG: z.number(),
      entryCount: z.number(),
    }),
  ),
});

type NutritionResponse = z.infer<typeof nutritionResponse>;

function toNutritionEntry(
  row: typeof schema.nutritionEntries.$inferSelect,
): z.infer<typeof nutritionEntrySchema> {
  return {
    id: row.id,
    name: row.name,
    amountLabel: row.amountLabel,
    kcal: row.kcal,
    proteinG: row.proteinG,
    carbsG: row.carbsG,
    fatG: row.fatG,
    source: row.source,
    meal: row.meal,
  };
}

const scanResponse = z.object({
  items: z
    .array(
      z.object({
        name: z.string(),
        portionGrams: z.number().min(0).max(5000),
        kcal: z.number().min(0).max(10000),
        proteinG: z.number().min(0).max(1000),
        carbsG: z.number().min(0).max(1000),
        fatG: z.number().min(0).max(1000),
      }),
    )
    .max(30),
  note: z.string(),
  /**
   * When Bryan gave a note/instruction (e.g. 只食咗 3 隻雞翼而且去咗皮),
   * one or two short Cantonese sentences saying exactly what was changed
   * because of it (items excluded, portion counted, skin/sauce removed,
   * shared fraction applied). Empty string when no note was given.
   */
  appliedNote: z.string(),
});

type ScanResponse = z.infer<typeof scanResponse>;

/** Bryan's protein rule: body weight x 2.0 g/kg, rounded to whole grams. */
function proteinForWeight(bodyWeightKg: number): number {
  return Math.round(bodyWeightKg * 2.0);
}

const DEFAULT_BODY_WEIGHT_KG = 60.45;

type NutritionPhaseRow = typeof schema.nutritionPhases.$inferSelect;

/**
 * The goal phase in effect on a local date. The daily target switches
 * automatically by date (身體重組 through its end date, 增肌 from its start
 * date) with no manual apply step. If edited dates leave a gap, the most
 * recent phase that has started stays in effect; before the first phase
 * starts, the earliest phase applies.
 */
function activePhaseForDate(
  phases: NutritionPhaseRow[],
  date: string,
): NutritionPhaseRow | null {
  const sorted = [...phases].sort((a, b) => a.sortOrder - b.sortOrder);
  const covering = sorted.filter(
    (phase) =>
      phase.startDate <= date && (phase.endDate === null || date <= phase.endDate),
  );
  const latestCovering = covering[covering.length - 1];
  if (latestCovering) return latestCovering;
  const started = sorted.filter((phase) => phase.startDate <= date);
  return started[started.length - 1] ?? sorted[0] ?? null;
}

export const Actions = {
  getState: defineAction({
    description:
      "Returns Bryan's 4-day Upper/Lower plan for the given dated occurrences (one date per workout day) with each exercise's targets and starting weights, plus his saved ticks, reps and per-set weights for those dates and whether each session is finished.",
    request: z.object({
      sessions: z
        .array(z.object({ dayKey: z.string().min(1), date: dateSchema }))
        .min(1)
        .max(4),
    }),
    response: stateResponse,
    async handler(ctx, args): Promise<StateResponse> {
      const data = await loadData(ctx);
      return {
        days: args.sessions.map(({ dayKey, date }) => {
          const day = findDay(dayKey);
          return {
            key: day.key,
            name: day.name,
            weekday: day.weekday,
            focus: day.focus,
            date,
            status: data.statusByKey.get(`${date}|${day.key}`) ?? "active",
            exercises: buildExercises(data, date, day),
          };
        }),
      };
    },
  }),

  getHistory: defineAction({
    description:
      "Returns Bryan's permanent workout history: every dated session he has trained in, newest first, with sets done, total reps, total volume and finished/active status, for Day / Week / Month browsing.",
    request: z.object({}),
    response: historyResponse,
    async handler(ctx): Promise<HistoryResponse> {
      return buildHistory(await loadData(ctx));
    },
  }),

  getSessionDetail: defineAction({
    description:
      "Returns every exercise and set of one dated past workout session, with the weight and reps Bryan recorded for each set.",
    request: z.object(sessionRef),
    response: z.object({
      date: z.string(),
      dayKey: z.string(),
      dayName: z.string(),
      status: z.enum(["active", "finished"]),
      exercises: z.array(exerciseSchema),
    }),
    async handler(ctx, args) {
      const day = findDay(args.dayKey);
      const data = await loadData(ctx);
      return {
        date: args.date,
        dayKey: day.key,
        dayName: day.name,
        status: data.statusByKey.get(`${args.date}|${day.key}`) ?? "active",
        exercises: buildExercises(data, args.date, day),
      };
    },
  }),

  setSetDone: defineAction({
    description:
      "Ticks or unticks one set of one exercise in one dated workout session. Ticking fills in the target reps and current weight if Bryan has not entered his own, so history records what he did.",
    request: z.object({ ...setRef, done: z.boolean() }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const { exercise } = findExercise(args.dayKey, args.exerciseKey);
      const set = checkSetIndex(exercise, args.setIndex);
      await assertEditable(ctx, args.date, args.dayKey);
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.setProgress)
        .where(
          and(
            eq(schema.setProgress.sessionDate, args.date),
            eq(schema.setProgress.dayKey, args.dayKey),
            eq(schema.setProgress.exerciseKey, args.exerciseKey),
            eq(schema.setProgress.setIndex, args.setIndex),
          ),
        );
      const row = existing[0];
      let reps = row?.reps ?? null;
      let weightKg = row?.weightKg ?? null;
      let weightIsCustom = row?.weightIsCustom ?? 0;
      if (args.done) {
        if (reps === null) reps = set.targetMin;
        if (weightKg === null) {
          const data = await loadData(ctx);
          weightKg = defaultWeightFor(data, args.date, args.dayKey, exercise, args.setIndex);
          weightIsCustom = 0;
        }
      }
      await db
        .insert(schema.setProgress)
        .values({
          sessionDate: args.date,
          dayKey: args.dayKey,
          exerciseKey: args.exerciseKey,
          setIndex: args.setIndex,
          done: args.done ? 1 : 0,
          reps,
          weightKg,
          weightIsCustom,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [
            schema.setProgress.sessionDate,
            schema.setProgress.dayKey,
            schema.setProgress.exerciseKey,
            schema.setProgress.setIndex,
          ],
          set: { done: args.done ? 1 : 0, reps, weightKg, weightIsCustom, updatedAt: new Date() },
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setSetReps: defineAction({
    description:
      "Saves how many reps (or seconds, for plank) Bryan did on one set of one dated session; null clears it.",
    request: z.object({
      ...setRef,
      reps: z.number().int().min(0).max(999).nullable(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const { exercise } = findExercise(args.dayKey, args.exerciseKey);
      checkSetIndex(exercise, args.setIndex);
      await assertEditable(ctx, args.date, args.dayKey);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.setProgress)
        .values({
          sessionDate: args.date,
          dayKey: args.dayKey,
          exerciseKey: args.exerciseKey,
          setIndex: args.setIndex,
          reps: args.reps,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [
            schema.setProgress.sessionDate,
            schema.setProgress.dayKey,
            schema.setProgress.exerciseKey,
            schema.setProgress.setIndex,
          ],
          set: { reps: args.reps, updatedAt: new Date() },
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setSetWeight: defineAction({
    description:
      "Saves Bryan's own weight for one single set of an exercise in one dated session (e.g. dropping only the last set from 18 kg to 16 kg) without changing the other sets; null goes back to that set's starting weight.",
    request: z.object({
      ...setRef,
      weightKg: z.number().min(0).max(500).nullable(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const { exercise } = findExercise(args.dayKey, args.exerciseKey);
      const set = checkSetIndex(exercise, args.setIndex);
      const groupDef = exercise.weightGroups.find((g) => g.key === set.groupKey);
      if (!groupDef || groupDef.bodyweight) {
        throw new Error("呢個動作唔使set重量。");
      }
      await assertEditable(ctx, args.date, args.dayKey);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.setProgress)
        .values({
          sessionDate: args.date,
          dayKey: args.dayKey,
          exerciseKey: args.exerciseKey,
          setIndex: args.setIndex,
          weightKg: args.weightKg,
          weightIsCustom: args.weightKg === null ? 0 : 1,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [
            schema.setProgress.sessionDate,
            schema.setProgress.dayKey,
            schema.setProgress.exerciseKey,
            schema.setProgress.setIndex,
          ],
          set: {
            weightKg: args.weightKg,
            weightIsCustom: args.weightKg === null ? 0 : 1,
            updatedAt: new Date(),
          },
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setWeight: defineAction({
    description:
      "Saves Bryan's default weight for a whole exercise (overriding the plan's starting weight for future sessions); null goes back to the plan weight. Past sessions keep their recorded weights.",
    request: z.object({
      dayKey: z.string().min(1),
      exerciseKey: z.string().min(1),
      groupKey: z.string().min(1),
      weightKg: z.number().min(0).max(500).nullable(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const { exercise } = findExercise(args.dayKey, args.exerciseKey);
      const groupDef = exercise.weightGroups.find((g) => g.key === args.groupKey);
      if (!groupDef || groupDef.bodyweight) {
        throw new Error("呢個動作唔使set重量。");
      }
      const db = ctx.db<typeof schema>();
      if (args.weightKg === null) {
        await db
          .delete(schema.weightOverrides)
          .where(
            and(
              eq(schema.weightOverrides.dayKey, args.dayKey),
              eq(schema.weightOverrides.exerciseKey, args.exerciseKey),
              eq(schema.weightOverrides.groupKey, args.groupKey),
            ),
          );
      } else {
        await db
          .insert(schema.weightOverrides)
          .values({
            dayKey: args.dayKey,
            exerciseKey: args.exerciseKey,
            groupKey: args.groupKey,
            weightKg: args.weightKg,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [
              schema.weightOverrides.dayKey,
              schema.weightOverrides.exerciseKey,
              schema.weightOverrides.groupKey,
            ],
            set: { weightKg: args.weightKg, updatedAt: new Date() },
          });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  finishWorkout: defineAction({
    description:
      "Finishes and archives one dated workout session into Bryan's permanent history, locking its ticks, reps and weights until reopened; the next occurrence of that workout starts as a fresh checklist carrying forward the weights he used.",
    request: z.object(sessionRef),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const day = findDay(args.dayKey);
      const db = ctx.db<typeof schema>();
      const data = await loadData(ctx);
      const rows = data.progress.filter(
        (row) => row.sessionDate === args.date && row.dayKey === args.dayKey,
      );
      if (!rows.some((row) => row.done === 1)) {
        throw new Error("未剔任何一組，唔可以完成呢課。");
      }
      // Snapshot reps/weight on ticked sets that predate auto-fill, so the
      // archived session never changes when defaults move on.
      for (const row of rows) {
        if (row.done !== 1) continue;
        const exercise = day.exercises.find((e) => e.key === row.exerciseKey);
        const set = exercise?.sets[row.setIndex];
        if (!exercise || !set) continue;
        const reps = row.reps ?? set.targetMin;
        const weightKg =
          row.weightKg ?? defaultWeightFor(data, args.date, args.dayKey, exercise, row.setIndex);
        if (reps !== row.reps || weightKg !== row.weightKg) {
          await db
            .update(schema.setProgress)
            .set({ reps, weightKg, updatedAt: new Date() })
            .where(eq(schema.setProgress.id, row.id));
        }
      }
      await db
        .insert(schema.workoutSessions)
        .values({
          sessionDate: args.date,
          dayKey: args.dayKey,
          status: "finished",
          finishedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [schema.workoutSessions.sessionDate, schema.workoutSessions.dayKey],
          set: { status: "finished", finishedAt: new Date(), updatedAt: new Date() },
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  reopenWorkout: defineAction({
    description:
      "Reopens a finished dated workout session so Bryan can correct its ticks, reps or weights, then finish it again.",
    request: z.object(sessionRef),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      findDay(args.dayKey);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.workoutSessions)
        .values({
          sessionDate: args.date,
          dayKey: args.dayKey,
          status: "active",
          finishedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [schema.workoutSessions.sessionDate, schema.workoutSessions.dayKey],
          set: { status: "active", finishedAt: null, updatedAt: new Date() },
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  resetDay: defineAction({
    description:
      "Clears all ticks and reps for one dated workout session only, so Bryan can start that date fresh; other dates in his history are untouched and weights he set himself are kept.",
    request: z.object(sessionRef),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      findDay(args.dayKey);
      await assertEditable(ctx, args.date, args.dayKey);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.setProgress)
        .where(
          and(
            eq(schema.setProgress.sessionDate, args.date),
            eq(schema.setProgress.dayKey, args.dayKey),
          ),
        );
      for (const row of rows) {
        await db
          .update(schema.setProgress)
          .set({
            done: 0,
            reps: null,
            // Keep weights Bryan set himself; drop tick snapshots.
            weightKg: row.weightIsCustom === 1 ? row.weightKg : null,
            updatedAt: new Date(),
          })
          .where(eq(schema.setProgress.id, row.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setEffort: defineAction({
    description:
      "Saves Bryan's optional effort tap for one exercise in one dated session (太輕 light / 啱啱好 good / 太重 heavy), which feeds the progressive-overload suggestion for next time; null clears it.",
    request: z.object({
      ...sessionRef,
      exerciseKey: z.string().min(1),
      effort: z.enum(["light", "good", "heavy"]).nullable(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      findExercise(args.dayKey, args.exerciseKey);
      const db = ctx.db<typeof schema>();
      if (args.effort === null) {
        await db
          .delete(schema.exerciseEffort)
          .where(
            and(
              eq(schema.exerciseEffort.sessionDate, args.date),
              eq(schema.exerciseEffort.dayKey, args.dayKey),
              eq(schema.exerciseEffort.exerciseKey, args.exerciseKey),
            ),
          );
      } else {
        await db
          .insert(schema.exerciseEffort)
          .values({
            sessionDate: args.date,
            dayKey: args.dayKey,
            exerciseKey: args.exerciseKey,
            effort: args.effort,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [
              schema.exerciseEffort.sessionDate,
              schema.exerciseEffort.dayKey,
              schema.exerciseEffort.exerciseKey,
            ],
            set: { effort: args.effort, updatedAt: new Date() },
          });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  acceptNextWeights: defineAction({
    description:
      "Saves the per-set weights Bryan accepted (or overrode) from the progressive-overload suggestion after a session, so they carry into the next dated session of that exercise.",
    request: z.object({
      ...sessionRef,
      exerciseKey: z.string().min(1),
      weights: z
        .array(
          z.object({
            setIndex: z.number().int().min(0).max(20),
            weightKg: z.number().min(0).max(500),
          }),
        )
        .min(1)
        .max(20),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const { exercise } = findExercise(args.dayKey, args.exerciseKey);
      const db = ctx.db<typeof schema>();
      for (const { setIndex, weightKg } of args.weights) {
        checkSetIndex(exercise, setIndex);
        await db
          .insert(schema.acceptedNextWeights)
          .values({
            dayKey: args.dayKey,
            exerciseKey: args.exerciseKey,
            setIndex,
            weightKg,
            basedOnDate: args.date,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [
              schema.acceptedNextWeights.dayKey,
              schema.acceptedNextWeights.exerciseKey,
              schema.acceptedNextWeights.setIndex,
            ],
            set: { weightKg, basedOnDate: args.date, updatedAt: new Date() },
          });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  applyWeightsToSession: defineAction({
    description:
      "Applies accepted/overridden suggestion weights to every set of one exercise in the coming dated session, as Bryan's own per-set weights for that date.",
    request: z.object({
      ...sessionRef,
      exerciseKey: z.string().min(1),
      weights: z
        .array(
          z.object({
            setIndex: z.number().int().min(0).max(20),
            weightKg: z.number().min(0).max(500),
          }),
        )
        .min(1)
        .max(20),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const { exercise } = findExercise(args.dayKey, args.exerciseKey);
      await assertEditable(ctx, args.date, args.dayKey);
      const db = ctx.db<typeof schema>();
      for (const { setIndex, weightKg } of args.weights) {
        checkSetIndex(exercise, setIndex);
        await db
          .insert(schema.setProgress)
          .values({
            sessionDate: args.date,
            dayKey: args.dayKey,
            exerciseKey: args.exerciseKey,
            setIndex,
            weightKg,
            weightIsCustom: 1,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [
              schema.setProgress.sessionDate,
              schema.setProgress.dayKey,
              schema.setProgress.exerciseKey,
              schema.setProgress.setIndex,
            ],
            set: { weightKg, weightIsCustom: 1, updatedAt: new Date() },
          });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getNutrition: defineAction({
    description:
      "Returns Bryan's food entries for one local date (each tagged breakfast, lunch, dinner or snack), the daily kcal/protein target in effect on that date (chosen automatically from his goal phases by date: 身體重組 recomp through 5 Feb 2027, then 增肌 lean bulk from 6 Feb 2027, with no manual apply step; protein defaults to body weight x 2.0 g/kg), his goal phases, his recent/frequent foods for MyFitnessPal-style search suggestions, and per-day nutrition totals for his whole history so the UI can show day/week/month averages.",
    request: z.object({ date: dateSchema }),
    response: nutritionResponse,
    async handler(ctx, args): Promise<NutritionResponse> {
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.nutritionEntries);
      const settings = await db.select().from(schema.nutritionSettings);
      const phaseRows = await db.select().from(schema.nutritionPhases);
      const byDay = new Map<string, NutritionResponse["days"][number]>();
      for (const row of all) {
        const day = byDay.get(row.entryDate) ?? {
          date: row.entryDate,
          kcal: 0,
          proteinG: 0,
          carbsG: 0,
          fatG: 0,
          entryCount: 0,
        };
        day.kcal += row.kcal;
        day.proteinG += row.proteinG;
        day.carbsG += row.carbsG;
        day.fatG += row.fatG;
        day.entryCount += 1;
        byDay.set(row.entryDate, day);
      }
      const bodyWeightKg = settings[0]?.bodyWeightKg ?? DEFAULT_BODY_WEIGHT_KG;
      const activePhase = activePhaseForDate(phaseRows, args.date);
      return {
        date: args.date,
        targets: activePhase
          ? {
              kcal: activePhase.kcalTarget,
              proteinG:
                activePhase.proteinOverride === 1
                  ? activePhase.proteinTargetG
                  : proteinForWeight(bodyWeightKg),
              bodyWeightKg,
              proteinOverride: activePhase.proteinOverride === 1,
              phaseKey: activePhase.phaseKey,
              phaseName: activePhase.name,
            }
          : {
              kcal: settings[0]?.kcalTarget ?? 2000,
              proteinG:
                settings[0]?.proteinTargetG ?? proteinForWeight(DEFAULT_BODY_WEIGHT_KG),
              bodyWeightKg,
              proteinOverride: (settings[0]?.proteinOverride ?? 0) === 1,
              phaseKey: null,
              phaseName: null,
            },
        phases: phaseRows
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((row) => ({
            key: row.phaseKey,
            name: row.name,
            startDate: row.startDate,
            endDate: row.endDate,
            kcalTarget: row.kcalTarget,
            proteinTargetG: row.proteinTargetG,
            proteinOverride: row.proteinOverride === 1,
          })),
        entries: all
          .filter((row) => row.entryDate === args.date)
          .sort((a, b) => a.id - b.id)
          .map(toNutritionEntry),
        recentFoods: (() => {
          const byName = new Map<string, NutritionResponse["recentFoods"][number]>();
          for (const row of [...all].sort((a, b) => a.id - b.id)) {
            const key = row.name.trim().toLowerCase();
            const existing = byName.get(key);
            byName.set(key, {
              name: row.name,
              amountLabel: row.amountLabel,
              kcal: row.kcal,
              proteinG: row.proteinG,
              carbsG: row.carbsG,
              fatG: row.fatG,
              count: (existing?.count ?? 0) + 1,
              lastDate: row.entryDate,
            });
          }
          return [...byName.values()]
            .sort(
              (a, b) =>
                b.count - a.count || b.lastDate.localeCompare(a.lastDate),
            )
            .slice(0, 24);
        })(),
        days: [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date)),
      };
    },
  }),

  addNutritionEntries: defineAction({
    description:
      "Adds one or more food entries to Bryan's log for a local date under a meal (breakfast, lunch, dinner or snack), either typed in manually or photo-scan estimates he has reviewed, adjusted and confirmed.",
    request: z.object({
      date: dateSchema,
      entries: z.array(nutritionEntryInput).min(1).max(30),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const db = ctx.db<typeof schema>();
      for (const entry of args.entries) {
        await db.insert(schema.nutritionEntries).values({
          entryDate: args.date,
          name: entry.name.trim(),
          amountLabel: entry.amountLabel.trim(),
          kcal: entry.kcal,
          proteinG: entry.proteinG,
          carbsG: entry.carbsG,
          fatG: entry.fatG,
          source: entry.source,
          meal: entry.meal,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateNutritionEntry: defineAction({
    description:
      "Edits one food entry in Bryan's nutrition log (name, amount, kcal, protein, carbs, fat, and which meal it belongs to: breakfast, lunch, dinner or snack).",
    request: z.object({
      id: z.number().int().min(1),
      entry: nutritionEntryInput,
    }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.nutritionEntries)
        .set({
          name: args.entry.name.trim(),
          amountLabel: args.entry.amountLabel.trim(),
          kcal: args.entry.kcal,
          proteinG: args.entry.proteinG,
          carbsG: args.entry.carbsG,
          fatG: args.entry.fatG,
          meal: args.entry.meal,
          updatedAt: new Date(),
        })
        .where(eq(schema.nutritionEntries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteNutritionEntry: defineAction({
    description: "Deletes one food entry from Bryan's nutrition log.",
    request: z.object({ id: z.number().int().min(1) }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.nutritionEntries)
        .where(eq(schema.nutritionEntries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setNutritionTargets: defineAction({
    description:
      "Saves Bryan's body weight and the kcal/protein target of the goal phase in effect on the given date (the target switches automatically by date, so this edits that phase, e.g. 身體重組 before 6 Feb 2027 and 增肌 from then on). Protein is body weight x 2.0 g/kg unless proteinOverride is true, in which case the given proteinG is kept for that phase; updating body weight also recalculates protein for every goal phase that is not manually overridden.",
    request: z.object({
      date: dateSchema,
      kcal: z.number().min(500).max(10000),
      proteinG: z.number().min(10).max(500),
      bodyWeightKg: z.number().min(30).max(250),
      proteinOverride: z.boolean(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      const db = ctx.db<typeof schema>();
      const proteinG = args.proteinOverride
        ? args.proteinG
        : proteinForWeight(args.bodyWeightKg);
      await db
        .insert(schema.nutritionSettings)
        .values({
          id: 1,
          kcalTarget: args.kcal,
          proteinTargetG: proteinG,
          bodyWeightKg: args.bodyWeightKg,
          proteinOverride: args.proteinOverride ? 1 : 0,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [schema.nutritionSettings.id],
          set: {
            kcalTarget: args.kcal,
            proteinTargetG: proteinG,
            bodyWeightKg: args.bodyWeightKg,
            proteinOverride: args.proteinOverride ? 1 : 0,
            updatedAt: new Date(),
          },
        });
      // The kcal/protein edited here belong to the phase in effect on the
      // given date; the other phase keeps its own target for when its
      // dates arrive and the switch happens automatically.
      const phases = await db.select().from(schema.nutritionPhases);
      const activePhase = activePhaseForDate(phases, args.date);
      if (activePhase) {
        await db
          .update(schema.nutritionPhases)
          .set({
            kcalTarget: args.kcal,
            proteinTargetG: proteinG,
            proteinOverride: args.proteinOverride ? 1 : 0,
            updatedAt: new Date(),
          })
          .where(eq(schema.nutritionPhases.id, activePhase.id));
      }
      // Keep non-overridden phase protein in step with the new body weight.
      for (const phase of phases) {
        if (activePhase && phase.id === activePhase.id) continue;
        if (phase.proteinOverride === 0) {
          await db
            .update(schema.nutritionPhases)
            .set({
              proteinTargetG: proteinForWeight(args.bodyWeightKg),
              updatedAt: new Date(),
            })
            .where(eq(schema.nutritionPhases.id, phase.id));
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateNutritionPhase: defineAction({
    description:
      "Edits one goal phase (身體重組 recomp or 增肌 bulk): start/end dates (end can be null for open-ended), kcal target, and protein target, which follows body weight x 2.0 g/kg unless proteinOverride is true. The phase's target becomes the daily target automatically on its dates; there is no manual apply step.",
    request: z.object({
      key: z.enum(["recomp", "bulk"]),
      startDate: dateSchema,
      endDate: dateSchema.nullable(),
      kcal: z.number().min(500).max(10000),
      proteinG: z.number().min(10).max(500),
      proteinOverride: z.boolean(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<OkResponse> {
      if (args.endDate !== null && args.endDate < args.startDate) {
        throw new Error("結束日期唔可以早過開始日期，改返啱先儲存。");
      }
      const db = ctx.db<typeof schema>();
      const settings = await db.select().from(schema.nutritionSettings);
      const bodyWeightKg = settings[0]?.bodyWeightKg ?? DEFAULT_BODY_WEIGHT_KG;
      await db
        .update(schema.nutritionPhases)
        .set({
          startDate: args.startDate,
          endDate: args.endDate,
          kcalTarget: args.kcal,
          proteinTargetG: args.proteinOverride
            ? args.proteinG
            : proteinForWeight(bodyWeightKg),
          proteinOverride: args.proteinOverride ? 1 : 0,
          updatedAt: new Date(),
        })
        .where(eq(schema.nutritionPhases.phaseKey, args.key));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  scanFoodPhoto: defineAction({
    description:
      "Looks at a food photo Bryan uploaded and returns an estimate of each food, its portion in grams and kcal/protein/carbs/fat, for him to adjust and confirm before anything is logged. An optional note/instruction from Bryan (e.g. 只食咗 3 隻雞翼而且去咗皮, shared with others, sauce not eaten) is applied on top of the picture analysis, and appliedNote explains what it changed. Nothing is saved by this action.",
    request: z.object({
      dataBase64: z.string().min(1).max(15_000_000),
      mimeType: z.string().min(1),
      /** Bryan's own note about what he actually ate; may be empty. */
      note: z.string().max(600).optional(),
    }),
    response: scanResponse,
    async handler(ctx, args): Promise<ScanResponse> {
      if (args.mimeType !== "image/jpeg" && args.mimeType !== "image/png") {
        throw new Error("呢張相格式唔支援，試下用 JPG 或者 PNG。");
      }
      const userNote = args.note?.trim() ?? "";
      const result = await ctx.inference.complete(
        [
          "You are estimating nutrition from a photo of food for a personal food log.",
          "Identify each distinct food or drink item visible. For each item estimate the portion weight in grams as served (cooked weight), and estimate kcal, protein grams, carbohydrate grams and fat grams for that portion.",
          "Use typical nutrition values for the food as prepared (including visible oil, sauce, skin, breading). Be realistic rather than optimistic; if a portion is uncertain, pick the middle of the plausible range.",
          "Name each item in Traditional Chinese (Cantonese-friendly wording), short and clear, e.g. 白飯, 煎雞胸, 炒蛋, 西蘭花. If the photo shows packaged food with a readable label, use the label values for the visible amount.",
          "In note, write one short sentence in Cantonese (Traditional Chinese) about the main uncertainty, e.g.份量同油量係估算. If the photo does not show food, return an empty items list and say so in note.",
          ...(userNote
            ? [
                `IMPORTANT — the person who ate this food added this note/instruction, in their own words: 「${userNote}」`,
                "Apply that note ON TOP of the picture analysis; the note overrides what the photo alone suggests. Concretely:",
                "- Count ONLY the portion they actually ate. If the photo shows a whole table/shared dishes and the note says they ate only some items or a number of pieces (e.g. 3 chicken wings), return only those items/pieces and exclude everything else on the table.",
                "- If they removed the skin, estimate skinless values (less fat/kcal, portion weight without skin). If boneless or they did not eat the bone, use edible meat weight only.",
                "- If they did not eat the sauce/gravy/oil, exclude or sharply reduce it.",
                "- If the food was shared, apply the stated fraction (e.g. 同人分一半 = half of each shared item); if sharing is mentioned without a fraction, assume half and say so.",
                "- If the note gives an amount (pieces, bowls, grams, fraction), use that amount even if the photo shows more.",
                "In appliedNote, write one or two short sentences in Cantonese (Traditional Chinese) stating exactly what you changed because of the note, e.g. 跟你備註：成枱只計 3 隻雞翼，去皮後以去皮雞翼計，其他食物冇計入。If part of the note could not be applied or was ambiguous, say that too.",
              ]
            : [
                "No note was given: return an empty string for appliedNote.",
              ]),
        ].join("\n"),
        {
          schema: scanResponse,
          images: [{ dataBase64: args.dataBase64, mimeType: args.mimeType }],
        },
      );
      return result;
    },
  }),
} satisfies ActionsModule;
