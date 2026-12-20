import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { EXERCISE_IMAGES } from "./exerciseImages";
import { EXERCISE_VIDEOS } from "./exerciseVideos";
import { NutritionView } from "./Nutrition";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Day = State["days"][number];
type Exercise = Day["exercises"][number];
type WeightGroup = Exercise["weightGroups"][number];
type PlanSet = Exercise["sets"][number];
type HistorySession = ApiResponse<typeof api, "getHistory">["sessions"][number];
type SessionDetail = ApiResponse<typeof api, "getSessionDetail">;
type Suggestion = NonNullable<Exercise["nextSuggestion"]>;
type Effort = NonNullable<Exercise["effort"]>;

type RestTimerState = {
  exerciseName: string;
  /** The exercise's recommended rest; reset goes back to this. */
  baseSeconds: number;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  finished: boolean;
  endsAt: number | null;
};

type ViewingExercise = {
  key: string;
  name: string;
  cantonese: string;
  image: string;
  restSeconds: number;
  restLabel: string;
};

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Vibration is a bonus; never let it break the workout.
  }
}

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

type EditingWeight = {
  date: string;
  dayKey: string;
  exerciseKey: string;
  exerciseName: string;
  setIndex: number;
  /** This set's current effective weight. */
  weightKg: number | null;
  /** The exercise default this set falls back to when cleared. */
  defaultWeightKg: number | null;
  hasWeightOverride: boolean;
  perHand: boolean;
  trial: boolean;
};

const WEEKDAY_LABELS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

/** Days after Monday for each workout in the normal week. */
const DAY_OFFSETS: Record<string, number> = {
  "upper-a": 0, // Monday
  "lower-a": 1, // Tuesday
  "upper-b": 3, // Thursday
  "lower-b": 5, // Saturday
};

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function dateLabel(date: Date): string {
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

/** Local YYYY-MM-DD key a dated session is stored under. */
function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseDateKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

function fullDateLabel(key: string): string {
  const date = parseDateKey(key);
  return `${dateLabel(date)} ${weekdayLabel(date)}`;
}

function weekdayLabel(date: Date): string {
  return WEEKDAY_LABELS[date.getDay()] ?? "";
}

type Schedule = {
  today: Date;
  /** Actual calendar date of each workout in the current/upcoming week. */
  dates: Record<string, Date>;
  /** Workout key for today, or the next workout coming up on a rest day. */
  defaultDayKey: string;
  todayDayKey: string | null;
  nextDayKey: string | null;
  /** True in Christmas week 2026, when Lower B moves Sat 26 Dec -> Sun 27 Dec. */
  lowerBShifted: boolean;
};

/**
 * Work out the real dates for this week's workouts.
 *
 * Christmas week 2026 is the one exception Bryan already knows about: The
 * Gym Group is closed all day Sat 26 Dec, so that week's Lower B moves to
 * Sun 27 Dec instead of the usual Saturday.
 */
function getSchedule(now: Date): Schedule {
  const today = startOfDay(now);
  const daysSinceMonday = (today.getDay() + 6) % 7;
  let monday = addDays(today, -daysSinceMonday);

  const datesForWeek = (weekMonday: Date): Record<string, Date> => {
    const dates: Record<string, Date> = {};
    for (const [key, offset] of Object.entries(DAY_OFFSETS)) {
      dates[key] = addDays(weekMonday, offset);
    }
    const lowerB = dates["lower-b"];
    if (
      lowerB &&
      lowerB.getFullYear() === 2026 &&
      lowerB.getMonth() === 11 &&
      lowerB.getDate() === 26
    ) {
      dates["lower-b"] = addDays(lowerB, 1); // Sat 26 Dec closed -> Sun 27 Dec
    }
    return dates;
  };

  let dates = datesForWeek(monday);
  const lastWorkout = dates["lower-b"];
  if (lastWorkout && today > lastWorkout) {
    // This week's workouts are all behind us (e.g. a normal Sunday):
    // show next week's dates, starting with Monday's Upper A.
    monday = addDays(monday, 7);
    dates = datesForWeek(monday);
  }

  const orderedKeys = ["upper-a", "lower-a", "upper-b", "lower-b"];
  const todayDayKey = orderedKeys.find((key) => {
    const date = dates[key];
    return date !== undefined && sameDay(date, today);
  }) ?? null;
  const nextDayKey = orderedKeys.find((key) => {
    const date = dates[key];
    return date !== undefined && date > today;
  }) ?? null;

  const lowerB = dates["lower-b"];
  return {
    today,
    dates,
    defaultDayKey: todayDayKey ?? nextDayKey ?? "upper-a",
    todayDayKey,
    nextDayKey,
    lowerBShifted:
      lowerB !== undefined &&
      lowerB.getFullYear() === 2026 &&
      lowerB.getMonth() === 11 &&
      lowerB.getDate() === 27,
  };
}

/** 今日 / 聽日 for dates near today; empty string otherwise. */
function relativeLabel(schedule: Schedule, date: Date): string {
  if (sameDay(date, schedule.today)) return "今日";
  if (sameDay(date, addDays(schedule.today, 1))) return "聽日";
  return "";
}

function formatWeight(weightKg: number): string {
  return `${Number.isInteger(weightKg) ? weightKg : weightKg.toFixed(1)} kg`;
}

function weightLabel(group: WeightGroup): string {
  if (group.bodyweight) return "自身體重";
  if (group.weightKg === null) return "自己揀重量";
  return `${formatWeight(group.weightKg)}${group.perHand ? "/邊" : ""}`;
}

function setWeightLabel(weightKg: number | null, perHand: boolean): string {
  if (weightKg === null) return "自己揀重量";
  return `${formatWeight(weightKg)}${perHand ? "/邊" : ""}`;
}

function dayTotals(day: Day): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const exercise of day.exercises) {
    for (const set of exercise.sets) {
      total += 1;
      if (set.done) done += 1;
    }
  }
  return { done, total };
}

function patchSet(
  state: State,
  dayKey: string,
  exerciseKey: string,
  setIndex: number,
  patch: Partial<PlanSet>,
): State {
  return {
    days: state.days.map((day) =>
      day.key !== dayKey
        ? day
        : {
            ...day,
            exercises: day.exercises.map((exercise) =>
              exercise.key !== exerciseKey
                ? exercise
                : {
                    ...exercise,
                    sets: exercise.sets.map((set) =>
                      set.index === setIndex ? { ...set, ...patch } : set,
                    ),
                  },
            ),
          },
    ),
  };
}

export function App() {
  const queryClient = useQueryClient();
  const [selectedDayKey, setSelectedDayKey] = useState(
    () => getSchedule(new Date()).defaultDayKey,
  );
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<"training" | "nutrition" | "history">("training");
  const [editing, setEditing] = useState<EditingWeight | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [restTimer, setRestTimer] = useState<RestTimerState | null>(null);
  const [viewing, setViewing] = useState<ViewingExercise | null>(null);

  const startRest = (exerciseName: string, seconds: number) => {
    setRestTimer({
      exerciseName,
      baseSeconds: seconds,
      totalSeconds: seconds,
      remainingSeconds: seconds,
      running: true,
      finished: false,
      endsAt: Date.now() + seconds * 1000,
    });
  };

  const restRunning = restTimer?.running ?? false;
  const restEndsAt = restTimer?.endsAt ?? null;
  useEffect(() => {
    if (!restRunning || restEndsAt === null) return;
    const id = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000));
      if (remaining <= 0) {
        window.clearInterval(id);
        vibrate([250, 120, 250, 120, 450]);
        setRestTimer((timer) =>
          timer
            ? { ...timer, remainingSeconds: 0, running: false, finished: true, endsAt: null }
            : timer,
        );
      } else {
        setRestTimer((timer) =>
          timer && timer.remainingSeconds !== remaining
            ? { ...timer, remainingSeconds: remaining }
            : timer,
        );
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [restRunning, restEndsAt]);

  const toggleRestPause = () => {
    setRestTimer((timer) => {
      if (!timer || timer.finished) return timer;
      if (timer.running && timer.endsAt !== null) {
        return {
          ...timer,
          running: false,
          endsAt: null,
          remainingSeconds: Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000)),
        };
      }
      return {
        ...timer,
        running: true,
        endsAt: Date.now() + timer.remainingSeconds * 1000,
      };
    });
  };

  const addRest30 = () => {
    setRestTimer((timer) => {
      if (!timer) return timer;
      if (timer.finished) {
        return {
          ...timer,
          totalSeconds: 30,
          remainingSeconds: 30,
          running: true,
          finished: false,
          endsAt: Date.now() + 30_000,
        };
      }
      return {
        ...timer,
        totalSeconds: timer.totalSeconds + 30,
        remainingSeconds: timer.remainingSeconds + 30,
        endsAt: timer.endsAt === null ? null : timer.endsAt + 30_000,
      };
    });
  };

  const resetRest = () => {
    setRestTimer((timer) =>
      timer
        ? {
            ...timer,
            totalSeconds: timer.baseSeconds,
            remainingSeconds: timer.baseSeconds,
            running: true,
            finished: false,
            endsAt: Date.now() + timer.baseSeconds * 1000,
          }
        : timer,
    );
  };

  const schedule = getSchedule(new Date());
  const sessionRefs = ["upper-a", "lower-a", "upper-b", "lower-b"].flatMap((dayKey) => {
    const date = schedule.dates[dayKey];
    return date ? [{ dayKey, date: dateKey(date) }] : [];
  });

  const stateKey = ["state", sessionRefs.map((s) => `${s.dayKey}@${s.date}`).join(",")];
  const stateQuery = useQuery({
    queryKey: stateKey,
    queryFn: () => api.getState({ sessions: sessionRefs }),
  });

  const saveFailed = (prev: State | undefined) => {
    if (prev) queryClient.setQueryData(stateKey, prev);
    setNotice("儲存唔到，檢查網絡再試一次。");
  };

  const toggleSet = useMutation({
    mutationFn: (vars: {
      date: string;
      dayKey: string;
      exerciseKey: string;
      setIndex: number;
      done: boolean;
      /** Target reps/weight the server fills in on tick, for instant UI. */
      fillReps: number;
      fillWeightKg: number | null;
    }) =>
      api.setSetDone({
        date: vars.date,
        dayKey: vars.dayKey,
        exerciseKey: vars.exerciseKey,
        setIndex: vars.setIndex,
        done: vars.done,
      }),
    onMutate: async (vars) => {
      setNotice("");
      await queryClient.cancelQueries({ queryKey: ["state"] });
      const prev = queryClient.getQueryData<State>(stateKey);
      if (prev) {
        const current = prev.days
          .find((d) => d.key === vars.dayKey)
          ?.exercises.find((e) => e.key === vars.exerciseKey)?.sets[vars.setIndex];
        queryClient.setQueryData(
          stateKey,
          patchSet(prev, vars.dayKey, vars.exerciseKey, vars.setIndex, {
            done: vars.done,
            ...(vars.done && current?.reps === null ? { reps: vars.fillReps } : {}),
            ...(vars.done && current?.weightKg === null
              ? { weightKg: vars.fillWeightKg }
              : {}),
          }),
        );
      }
      return { prev };
    },
    onError: (_error, _vars, context) => saveFailed(context?.prev),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["state"] });
      queryClient.invalidateQueries({ queryKey: ["history"] });
    },
  });

  const setReps = useMutation({
    mutationFn: (vars: {
      date: string;
      dayKey: string;
      exerciseKey: string;
      setIndex: number;
      reps: number | null;
    }) => api.setSetReps(vars),
    onMutate: async (vars) => {
      setNotice("");
      await queryClient.cancelQueries({ queryKey: ["state"] });
      const prev = queryClient.getQueryData<State>(stateKey);
      if (prev) {
        queryClient.setQueryData(
          stateKey,
          patchSet(prev, vars.dayKey, vars.exerciseKey, vars.setIndex, { reps: vars.reps }),
        );
      }
      return { prev };
    },
    onError: (_error, _vars, context) => saveFailed(context?.prev),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["state"] });
      queryClient.invalidateQueries({ queryKey: ["history"] });
    },
  });

  const setWeight = useMutation({
    mutationFn: (vars: {
      date: string;
      dayKey: string;
      exerciseKey: string;
      setIndex: number;
      weightKg: number | null;
      defaultWeightKg: number | null;
    }) =>
      api.setSetWeight({
        date: vars.date,
        dayKey: vars.dayKey,
        exerciseKey: vars.exerciseKey,
        setIndex: vars.setIndex,
        weightKg: vars.weightKg,
      }),
    onMutate: async (vars) => {
      setNotice("");
      await queryClient.cancelQueries({ queryKey: ["state"] });
      const prev = queryClient.getQueryData<State>(stateKey);
      if (prev) {
        queryClient.setQueryData(
          stateKey,
          patchSet(prev, vars.dayKey, vars.exerciseKey, vars.setIndex, {
            weightKg: vars.weightKg ?? vars.defaultWeightKg,
            hasWeightOverride: vars.weightKg !== null,
          }),
        );
      }
      return { prev };
    },
    onSuccess: () => setEditing(null),
    onError: (_error, _vars, context) => saveFailed(context?.prev),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["state"] });
      queryClient.invalidateQueries({ queryKey: ["history"] });
    },
  });

  const resetDay = useMutation({
    mutationFn: (vars: { date: string; dayKey: string }) => api.resetDay(vars),
    onMutate: async (vars) => {
      setNotice("");
      await queryClient.cancelQueries({ queryKey: ["state"] });
      const prev = queryClient.getQueryData<State>(stateKey);
      if (prev) {
        queryClient.setQueryData(stateKey, {
          days: prev.days.map((day) =>
            day.key !== vars.dayKey
              ? day
              : {
                  ...day,
                  exercises: day.exercises.map((exercise) => ({
                    ...exercise,
                    sets: exercise.sets.map((set) => ({ ...set, done: false, reps: null })),
                  })),
                },
          ),
        });
      }
      return { prev };
    },
    onSuccess: () => setConfirmReset(false),
    onError: (_error, _vars, context) => saveFailed(context?.prev),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["state"] });
      queryClient.invalidateQueries({ queryKey: ["history"] });
    },
  });

  const finishWorkout = useMutation({
    mutationFn: (vars: { date: string; dayKey: string }) => api.finishWorkout(vars),
    onMutate: () => setNotice(""),
    onSuccess: () => {
      setConfirmFinish(false);
      vibrate([120, 80, 200]);
    },
    onError: () => setNotice("儲存唔到，檢查網絡再試一次。"),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["state"] });
      queryClient.invalidateQueries({ queryKey: ["history"] });
    },
  });

  const reopenWorkout = useMutation({
    mutationFn: (vars: { date: string; dayKey: string }) => api.reopenWorkout(vars),
    onMutate: () => setNotice(""),
    onError: () => setNotice("儲存唔到，檢查網絡再試一次。"),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["state"] });
      queryClient.invalidateQueries({ queryKey: ["history"] });
    },
  });

  const setEffort = useMutation({
    mutationFn: (vars: {
      date: string;
      dayKey: string;
      exerciseKey: string;
      effort: Effort | null;
    }) => api.setEffort(vars),
    onMutate: () => setNotice(""),
    onError: () => setNotice("儲存唔到，檢查網絡再試一次。"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
  });

  const acceptNextWeights = useMutation({
    mutationFn: (vars: {
      date: string;
      dayKey: string;
      exerciseKey: string;
      weights: { setIndex: number; weightKg: number }[];
    }) => api.acceptNextWeights(vars),
    onMutate: () => setNotice(""),
    onError: () => setNotice("儲存唔到，檢查網絡再試一次。"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
  });

  const applyWeightsToSession = useMutation({
    mutationFn: (vars: {
      date: string;
      dayKey: string;
      exerciseKey: string;
      weights: { setIndex: number; weightKg: number }[];
    }) => api.applyWeightsToSession(vars),
    onMutate: () => setNotice(""),
    onError: () => setNotice("儲存唔到，檢查網絡再試一次。"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
  });

  const showVideo = (exercise: Exercise) => {
    const image = EXERCISE_IMAGES[exercise.key];
    if (image) {
      setViewing({
        key: exercise.key,
        name: exercise.name,
        cantonese: exercise.cantonese,
        image,
        restSeconds: exercise.restSeconds,
        restLabel: exercise.restLabel,
      });
    }
  };

  if (stateQuery.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
        <p className="text-xl font-bold text-[var(--text)]">載入緊…</p>
      </div>
    );
  }

  if (stateQuery.isError || !stateQuery.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg)] px-4">
        <p className="text-center text-lg font-bold text-[var(--text)]">
          載入唔到，檢查網絡再試。
        </p>
        <button
          type="button"
          onClick={() => stateQuery.refetch()}
          className="h-12 rounded-2xl bg-[var(--accent)] px-8 text-lg font-extrabold text-[var(--on-accent)]"
        >
          再試一次
        </button>
      </div>
    );
  }

  const days = stateQuery.data.days;
  const day = days.find((d) => d.key === selectedDayKey) ?? days[0];
  if (!day) return null;
  const finished = day.status === "finished";
  const dayDate = schedule.dates[day.key];
  const dayRelative = dayDate ? relativeLabel(schedule, dayDate) : "";
  const nextDay = schedule.nextDayKey
    ? days.find((d) => d.key === schedule.nextDayKey)
    : undefined;
  const nextDate = schedule.nextDayKey ? schedule.dates[schedule.nextDayKey] : undefined;
  const todayDay = schedule.todayDayKey
    ? days.find((d) => d.key === schedule.todayDayKey)
    : undefined;
  const { done, total } = dayTotals(day);
  const allDone = total > 0 && done === total;
  const progressPct = total === 0 ? 0 : done / total;
  const ringCircumference = 2 * Math.PI * 26;

  return (
    <div className="min-h-screen text-[var(--text)]">
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] px-3 pt-safe backdrop-blur-md">
        <div className="mx-auto w-full max-w-2xl">
        <p className="pt-1.5 text-center text-[12px] leading-tight font-extrabold">
          今日 {dateLabel(schedule.today)} {weekdayLabel(schedule.today)}
          {todayDay ? (
            <span className="text-[var(--accent)]"> · 做 {todayDay.name}</span>
          ) : (
            <span className="text-[var(--dim)]">
              {" "}· 休息日
              {nextDay && nextDate
                ? `，下一課${relativeLabel(schedule, nextDate) || `${dateLabel(nextDate)} ${weekdayLabel(nextDate)}`} ${nextDay.name}`
                : ""}
            </span>
          )}
        </p>
        {view === "training" && schedule.lowerBShifted && (
          <p className="pt-0.5 text-center text-[11px] leading-tight font-bold text-[var(--trial)]">
            聖誕週：26/12 gym 唔開，Lower B 改 27/12
          </p>
        )}
        <nav aria-label="訓練、飲食定歷史記錄" className="grid grid-cols-3 gap-2 pt-1.5 pb-1.5">
          {(
            [
              { key: "training", label: "訓練" },
              { key: "nutrition", label: "飲食" },
              { key: "history", label: "歷史記錄" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              aria-pressed={view === tab.key}
              aria-label={tab.key === "training" ? "睇訓練清單" : tab.key === "nutrition" ? "睇飲食記錄" : "睇歷史記錄"}
              onClick={() => setView(tab.key)}
              className={`h-9 rounded-xl border-2 text-sm font-black transition-transform active:scale-95 ${
                view === tab.key
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-[0_0_18px_rgba(184,245,61,0.35)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        {view === "training" && (
          <>
        <nav aria-label="揀邊一日" className="grid grid-cols-4 gap-2">
          {days.map((d) => {
            const totals = dayTotals(d);
            const selected = d.key === day.key;
            const date = schedule.dates[d.key];
            const relative = date ? relativeLabel(schedule, date) : "";
            return (
              <button
                key={d.key}
                type="button"
                aria-pressed={selected}
                aria-label={`揀 ${d.name}${date ? ` ${dateLabel(date)} ${weekdayLabel(date)}` : ` ${d.weekday}`}${relative ? `（${relative}）` : ""}，已完成 ${totals.done} / ${totals.total} 組`}
                onClick={() => {
                  setSelectedDayKey(d.key);
                  setConfirmReset(false);
                  setConfirmFinish(false);
                }}
                className={`rounded-xl border-2 px-1 py-1 transition-transform active:scale-95 ${
                  selected
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-[0_0_18px_rgba(184,245,61,0.35)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                }`}
              >
                <span className="block text-[12px] leading-tight font-black tracking-wide whitespace-nowrap uppercase">
                  {d.name}
                </span>
                <span
                  className={`block text-xs leading-tight font-bold whitespace-nowrap ${
                    selected ? "" : "text-[var(--dim)]"
                  }`}
                >
                  {date
                    ? relative
                      ? `${relative} ${dateLabel(date)}`
                      : `${dateLabel(date)} ${weekdayLabel(date)}`
                    : d.weekday}
                </span>
                {d.status === "finished" && (
                  <span
                    className={`block text-[10px] leading-tight font-bold whitespace-nowrap ${
                      selected ? "" : "text-[var(--dim)]"
                    }`}
                  >
                    ✓ 已存入歷史
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center justify-between gap-2 pt-2 pb-1">
          <div className="min-w-0">
            <p className="truncate text-xl leading-tight font-black tracking-tight uppercase">
              {day.name}
              {dayRelative && (
                <span className="ml-2 align-middle text-sm font-extrabold text-[var(--accent)]">
                  {dayRelative}
                </span>
              )}
              <span className="ml-2 align-middle text-sm font-bold text-[var(--dim)] normal-case">
                {dayDate ? `${dateLabel(dayDate)} ${weekdayLabel(dayDate)}` : day.weekday} ·{" "}
                {day.focus}
              </span>
            </p>
            <p aria-live="polite" className="text-sm leading-tight font-extrabold text-[var(--accent)]">
              已完成 {done} / {total} 組
            </p>
          </div>
          <div className="relative h-10 w-10 shrink-0" aria-hidden="true">
            <svg viewBox="0 0 64 64" className="h-10 w-10 -rotate-90">
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke="var(--surface-alt)"
                strokeWidth="7"
              />
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringCircumference * (1 - progressPct)}
                className="transition-[stroke-dashoffset] duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs leading-none font-black">
                {Math.round(progressPct * 100)}%
              </span>
            </div>
          </div>
        </div>
        <div
          className="mb-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface-alt)]"
          role="progressbar"
          aria-label={`${day.name} 進度`}
          aria-valuenow={done}
          aria-valuemin={0}
          aria-valuemax={total}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--accent-strong)] to-[var(--accent)] shadow-[0_0_12px_rgba(184,245,61,0.55)] transition-[width] duration-500 ease-out"
            style={{ width: `${progressPct * 100}%` }}
          />
        </div>
          </>
        )}
        </div>
      </header>

      <main
        className={`mx-auto w-full max-w-2xl px-3 pt-2 ${restTimer ? "pb-52" : "pb-10"}`}
      >
        {notice && (
          <p
            role="status"
            className="mb-2 rounded-2xl border-2 border-[var(--danger)] px-4 py-3 font-bold text-[var(--danger)]"
          >
            {notice}
          </p>
        )}

        {view === "history" ? (
          <HistoryView onShowVideo={showVideo} />
        ) : view === "nutrition" ? (
          <NutritionView />
        ) : (
          <>
        {finished ? (
          <div className="completion-pop mb-2 rounded-[var(--radius)] bg-[var(--accent)] px-4 py-3.5 text-center text-[var(--on-accent)] shadow-[0_10px_36px_rgba(184,245,61,0.35)]">
            <p className="text-3xl font-black tracking-tight">呢課完成咗，好嘢 Bryan！</p>
            <p className="mt-1 text-base font-bold">
              {fullDateLabel(day.date)} {day.name} 已存入歷史記錄，下次做 {day.name}{" "}
              會係全新清單，重量跟返今次。
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-label="睇歷史記錄"
                onClick={() => setView("history")}
                className="h-12 rounded-xl bg-black/20 text-base font-black transition-transform active:scale-95"
              >
                睇歷史記錄
              </button>
              <button
                type="button"
                aria-label={`重新打開 ${day.name} 修改`}
                disabled={reopenWorkout.isPending}
                onClick={() => reopenWorkout.mutate({ date: day.date, dayKey: day.key })}
                className="h-12 rounded-xl bg-black/20 text-base font-black transition-transform active:scale-95 disabled:opacity-60"
              >
                重新打開修改
              </button>
            </div>
          </div>
        ) : (
          allDone && (
            <div className="completion-pop mb-2 rounded-[var(--radius)] bg-[var(--accent)] px-4 py-3.5 text-center text-[var(--on-accent)] shadow-[0_10px_36px_rgba(184,245,61,0.35)]">
              <p className="text-3xl font-black tracking-tight">全部做晒，好嘢 Bryan！</p>
              <p className="mt-1 text-base font-bold">
                撳下面「完成訓練」存入歷史，記得飲水，行 10–15 分鐘斜路放鬆下。
              </p>
            </div>
          )
        )}

        <div className="flex flex-col gap-2">
          {day.exercises.map((exercise, exerciseIndex) => (
            <ExerciseCard
              key={exercise.key}
              dayKey={day.key}
              exercise={exercise}
              exerciseIndex={exerciseIndex}
              locked={finished}
              onToggle={(setIndex, nextDone) => {
                const set = exercise.sets[setIndex];
                toggleSet.mutate({
                  date: day.date,
                  dayKey: day.key,
                  exerciseKey: exercise.key,
                  setIndex,
                  done: nextDone,
                  fillReps: set?.targetMin ?? 0,
                  fillWeightKg: set?.weightKg ?? null,
                });
                if (nextDone) {
                  vibrate(25);
                  // Start resting straight away, unless that was the last
                  // set of the whole workout.
                  if (done + 1 < total) {
                    startRest(exercise.name, exercise.restSeconds);
                  }
                }
              }}
              onStartRest={() => startRest(exercise.name, exercise.restSeconds)}
              onShowVideo={() => showVideo(exercise)}
              onEffort={(effort) =>
                setEffort.mutate({
                  date: day.date,
                  dayKey: day.key,
                  exerciseKey: exercise.key,
                  effort,
                })
              }
              onAcceptNext={(weights) =>
                acceptNextWeights.mutate({
                  date: day.date,
                  dayKey: day.key,
                  exerciseKey: exercise.key,
                  weights,
                })
              }
              onApplyPrior={(weights) =>
                applyWeightsToSession.mutate({
                  date: day.date,
                  dayKey: day.key,
                  exerciseKey: exercise.key,
                  weights,
                })
              }
              suggestionSaving={
                acceptNextWeights.isPending || applyWeightsToSession.isPending
              }
              onReps={(setIndex, reps) =>
                setReps.mutate({
                  date: day.date,
                  dayKey: day.key,
                  exerciseKey: exercise.key,
                  setIndex,
                  reps,
                })
              }
              onEditWeight={(set, group) =>
                setEditing({
                  date: day.date,
                  dayKey: day.key,
                  exerciseKey: exercise.key,
                  exerciseName: exercise.name,
                  setIndex: set.index,
                  weightKg: set.weightKg,
                  defaultWeightKg: set.defaultWeightKg,
                  hasWeightOverride: set.hasWeightOverride,
                  perHand: group.perHand,
                  trial: group.trial,
                })
              }
            />
          ))}
        </div>

        {!finished && (
          <div className="mt-4">
            {confirmFinish ? (
              <div className="rounded-[var(--radius)] border-2 border-[var(--accent)] bg-[var(--surface)] p-3">
                <p className="text-base font-extrabold">
                  仲有 {total - done} 組未剔，確定完成呢課？
                </p>
                <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">
                  完成之後會存入 {fullDateLabel(day.date)} 嘅歷史記錄；想改可以重新打開。
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmFinish(false)}
                    className="h-11 rounded-xl border-2 border-[var(--border)] text-base font-extrabold"
                  >
                    繼續做
                  </button>
                  <button
                    type="button"
                    disabled={finishWorkout.isPending}
                    onClick={() => finishWorkout.mutate({ date: day.date, dayKey: day.key })}
                    className="h-11 rounded-xl bg-[var(--accent)] text-base font-extrabold text-[var(--on-accent)] disabled:opacity-60"
                  >
                    確定完成
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                aria-label={
                  dayRelative === "今日"
                    ? "完成今日訓練，存入歷史記錄"
                    : `完成 ${fullDateLabel(day.date)} ${day.name} 訓練，存入歷史記錄`
                }
                disabled={done === 0 || finishWorkout.isPending}
                onClick={() => {
                  if (allDone) {
                    finishWorkout.mutate({ date: day.date, dayKey: day.key });
                  } else {
                    setConfirmFinish(true);
                  }
                }}
                className="h-13 w-full rounded-xl bg-[var(--accent)] text-lg font-black text-[var(--on-accent)] shadow-[0_10px_30px_rgba(184,245,61,0.3)] transition-transform active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
              >
                {finishWorkout.isPending
                  ? "儲存緊…"
                  : dayRelative === "今日"
                    ? "✓ 完成今日訓練"
                    : `✓ 完成 ${day.name} 訓練`}
              </button>
            )}
            <p className="mt-1.5 text-center text-xs font-bold text-[var(--dim)]">
              {done === 0
                ? "剔咗組之後就可以完成，成課會按日期存入歷史。"
                : "完成之後存入歷史，下次做呢課會係全新清單，唔使再刪。"}
            </p>
          </div>
        )}

        {!finished && (
        <div className="mt-4">
          {confirmReset ? (
            <div className="rounded-[var(--radius)] border-2 border-[var(--danger)] bg-[var(--surface)] p-3">
              <p className="text-base font-extrabold">
                真係清除 {fullDateLabel(day.date)} {day.name}？
              </p>
              <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">
                只會清除呢一日嘅剔號同下數，其他日子嘅歷史記錄唔會受影響；改過嘅重量會保留。
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="h-11 rounded-xl border-2 border-[var(--border)] text-base font-extrabold"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={resetDay.isPending}
                  onClick={() => resetDay.mutate({ date: day.date, dayKey: day.key })}
                  className="h-11 rounded-xl bg-[var(--danger)] text-base font-extrabold text-white disabled:opacity-60"
                >
                  確定清除
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="h-11 w-full rounded-xl border-2 border-[var(--danger)] text-base font-extrabold text-[var(--danger)]"
            >
              清除呢一日所有剔號
            </button>
          )}
        </div>
        )}
          </>
        )}
      </main>

      {restTimer && (
        <RestTimerBar
          timer={restTimer}
          onTogglePause={toggleRestPause}
          onAdd30={addRest30}
          onReset={resetRest}
          onClose={() => setRestTimer(null)}
        />
      )}

      {viewing && (
        <VideoModal
          viewing={viewing}
          onClose={() => setViewing(null)}
          onStartRest={() => {
            startRest(viewing.name, viewing.restSeconds);
            setViewing(null);
          }}
        />
      )}

      {editing && (
        <WeightEditor
          editing={editing}
          saving={setWeight.isPending}
          onClose={() => setEditing(null)}
          onSave={(weightKg) =>
            setWeight.mutate({
              date: editing.date,
              dayKey: editing.dayKey,
              exerciseKey: editing.exerciseKey,
              setIndex: editing.setIndex,
              weightKg,
              defaultWeightKg: editing.defaultWeightKg,
            })
          }
        />
      )}
    </div>
  );
}

function VideoModal({
  viewing,
  onClose,
  onStartRest,
}: {
  viewing: ViewingExercise;
  onClose: () => void;
  onStartRest: () => void;
}) {
  const video = EXERCISE_VIDEOS[viewing.key];
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/95 px-4 pt-safe pb-safe">
      <div className="mx-auto w-full max-w-2xl py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-2xl leading-tight font-black tracking-tight">{viewing.name}</h2>
            <p className="mt-0.5 font-bold text-[var(--dim)]">
              {viewing.cantonese} · 休息 {viewing.restLabel}
            </p>
          </div>
          <button
            type="button"
            aria-label="關閉示範片"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-alt)] text-xl font-black"
          >
            ✕
          </button>
        </div>

        {video ? (
          <>
            <div className="relative mt-2.5 aspect-video w-full overflow-hidden rounded-2xl bg-[var(--surface-alt)]">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1&mute=1&playsinline=1&rel=0`}
                title={`${viewing.name} 正確姿勢示範片：${video.title}`}
                sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="absolute inset-0 h-full w-full border-0"
              />
            </div>
            <p className="mt-2 text-sm font-bold text-[var(--dim)]">
              示範片會喺度自動播放（靜音），想聽聲撳片入面嘅喇叭。來源：
              <a
                href={video.watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-extrabold text-[var(--accent)] underline underline-offset-4"
              >
                {video.channel}
                {video.duration ? ` · ${video.duration}` : ""}
              </a>
            </p>

            <section
              aria-label={`${viewing.name} 姿勢提示`}
              className="mt-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3"
            >
              <h3 className="text-base font-black text-[var(--accent)]">記住呢幾點</h3>
              <ul className="mt-2 flex flex-col gap-1.5">
                {video.cues.map((cue) => (
                  <li key={cue} className="flex gap-2 text-base font-bold">
                    <span aria-hidden="true" className="font-black text-[var(--accent)]">
                      ✓
                    </span>
                    <span>{cue}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 rounded-2xl bg-[var(--trial-bg)] px-3 py-2.5 font-bold text-[var(--trial)]">
                常見錯誤：{video.mistake}
              </p>
            </section>
          </>
        ) : (
          <img
            src={viewing.image}
            alt={`${viewing.name} ${viewing.cantonese} 示範`}
            className="mt-3 max-h-[62vh] w-full rounded-3xl object-contain"
          />
        )}

        <button
          type="button"
          aria-label={`開始 ${viewing.name} 休息計時 ${viewing.restLabel}`}
          onClick={onStartRest}
          className="mt-3 h-12 w-full rounded-xl bg-[var(--accent)] text-lg font-black text-[var(--on-accent)]"
        >
          開始休息 {viewing.restLabel}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="mt-2 h-11 w-full rounded-xl border-2 border-[var(--border)] text-base font-extrabold"
        >
          返去訓練
        </button>
      </div>
    </div>
  );
}

function suggestionWeightText(group: Suggestion["groups"][number]): string {
  if (group.bodyweight) return "自身體重";
  if (group.weightKg === null) return "自己揀重量";
  return `${formatWeight(group.weightKg)}${group.perHand ? "/邊" : ""}`;
}

function SuggestionPanel({
  suggestion,
  title,
  acceptedText,
  saving,
  onAccept,
}: {
  suggestion: Suggestion;
  title: string;
  acceptedText: string;
  saving: boolean;
  onAccept: (weights: { setIndex: number; weightKg: number }[]) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      suggestion.groups.map((group) => [
        group.groupKey,
        group.weightKg === null ? "" : String(group.weightKg),
      ]),
    ),
  );
  const [error, setError] = useState("");
  const weightText = suggestion.groups
    .map((group) =>
      group.label
        ? `${group.label} ${suggestionWeightText(group)}`
        : suggestionWeightText(group),
    )
    .join(" · ");
  const editable =
    !suggestion.accepted &&
    suggestion.kind !== "maintain" &&
    suggestion.groups.some((group) => !group.bodyweight && group.weightKg !== null);

  const accept = () => {
    const weights: { setIndex: number; weightKg: number }[] = [];
    for (const group of suggestion.groups) {
      if (group.bodyweight || group.weightKg === null) continue;
      const value = Number.parseFloat(drafts[group.groupKey] ?? "");
      if (Number.isNaN(value) || value <= 0) {
        setError("重量要填正數，例如 20 或 22.5。");
        return;
      }
      for (const setIndex of group.setIndexes) {
        weights.push({ setIndex, weightKg: Math.round(value * 10) / 10 });
      }
    }
    setError("");
    onAccept(weights);
  };

  return (
    <section
      aria-label={`${title}：${weightText}。${suggestion.reason}`}
      className="mt-2 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] p-2.5"
    >
      <p className="text-base leading-tight font-black">
        {title}：<span className="text-[var(--accent)]">{weightText}</span>
      </p>
      <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">{suggestion.reason}</p>
      {suggestion.accepted ? (
        <p className="mt-2 font-black text-[var(--accent)]">{acceptedText}</p>
      ) : editable ? (
        <>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            {suggestion.groups
              .filter((group) => !group.bodyweight && group.weightKg !== null)
              .map((group) => (
                <div key={group.groupKey} className="min-w-28 flex-1">
                  <label
                    htmlFor={`suggestion-${suggestion.basedOnDate}-${group.groupKey}-${title}`}
                    className="block text-xs font-extrabold text-[var(--dim)]"
                  >
                    {group.label ? `${group.label} ` : ""}重量 kg{group.perHand ? "（每邊）" : ""}
                    ，可以改
                  </label>
                  <input
                    id={`suggestion-${suggestion.basedOnDate}-${group.groupKey}-${title}`}
                    aria-label={`${title} ${group.label} 重量 kg，可以改`}
                    inputMode="decimal"
                    value={drafts[group.groupKey] ?? ""}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [group.groupKey]: event.target.value.replace(/[^0-9.]/g, ""),
                      }))
                    }
                    onFocus={(event) => event.target.select()}
                    className="mt-1 h-11 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--bg)] px-2 text-center text-lg font-black text-[var(--text)]"
                  />
                </div>
              ))}
            <button
              type="button"
              aria-label={`接受${title} ${weightText}`}
              disabled={saving}
              onClick={accept}
              className="h-11 flex-1 rounded-xl bg-[var(--accent)] px-3 text-base font-black whitespace-nowrap text-[var(--on-accent)] active:scale-[0.98] disabled:opacity-60"
            >
              {saving ? "儲存緊…" : "接受呢個重量"}
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-2 font-bold text-[var(--danger)]">
              {error}
            </p>
          )}
        </>
      ) : null}
    </section>
  );
}

function ExerciseCard({
  dayKey,
  exercise,
  exerciseIndex,
  locked,
  onToggle,
  onReps,
  onEditWeight,
  onStartRest,
  onShowVideo,
  onEffort,
  onAcceptNext,
  onApplyPrior,
  suggestionSaving,
}: {
  dayKey: string;
  exercise: Exercise;
  exerciseIndex: number;
  locked: boolean;
  onToggle: (setIndex: number, done: boolean) => void;
  onReps: (setIndex: number, reps: number | null) => void;
  onEditWeight: (set: PlanSet, group: WeightGroup) => void;
  onStartRest: () => void;
  onShowVideo: () => void;
  onEffort: (effort: Effort | null) => void;
  onAcceptNext: (weights: { setIndex: number; weightKg: number }[]) => void;
  onApplyPrior: (weights: { setIndex: number; weightKg: number }[]) => void;
  suggestionSaving: boolean;
}) {
  const exerciseDone = exercise.sets.every((set) => set.done);
  const image = EXERCISE_IMAGES[exercise.key];
  return (
    <section
      aria-label={`${exercise.name} ${exercise.cantonese}`}
      className={`rounded-[var(--radius)] border bg-[var(--surface)] p-3 shadow-[0_14px_34px_rgba(0,0,0,0.45)] transition-colors ${
        exerciseDone ? "border-[var(--accent)]" : "border-[var(--border)]"
      }`}
    >
      <div className="flex items-start gap-2">
        {image ? (
          <button
            type="button"
            aria-label={`睇 ${exercise.name} 正確姿勢示範片`}
            onClick={onShowVideo}
            className="relative h-[76px] w-[76px] shrink-0 overflow-hidden rounded-2xl border border-[var(--border)] transition-transform active:scale-95"
          >
            <img
              src={image}
              alt={`${exercise.name} ${exercise.cantonese} 示範`}
              loading="lazy"
              className="h-full w-full object-cover"
            />
            <span
              aria-hidden="true"
              className={`absolute top-1 left-1 flex h-6 min-w-6 items-center justify-center rounded-lg px-1 text-sm font-black ${
                exerciseDone
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-black/70 text-[var(--accent)]"
              }`}
            >
              {exerciseDone ? "✓" : exerciseIndex + 1}
            </span>
            <span
              aria-hidden="true"
              className="absolute right-1 bottom-1 flex h-6 items-center gap-0.5 rounded-md bg-[var(--accent)] px-1.5 text-xs font-black text-[var(--on-accent)] shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
            >
              ▶ 睇示範
            </span>
          </button>
        ) : (
          <span
            aria-hidden="true"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-black ${
              exerciseDone
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface-alt)] text-[var(--accent)]"
            }`}
          >
            {exerciseIndex + 1}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-xl leading-tight font-black tracking-tight">{exercise.name}</h2>
          <p className="mt-0.5 font-bold text-[var(--dim)]">
            {exercise.cantonese} · {exercise.targetLabel}
            {exerciseDone && <span className="text-[var(--accent)]"> · 做晒</span>}
          </p>
          <button
            type="button"
            aria-label={`開始 ${exercise.name} 休息計時，建議休息 ${exercise.restLabel}`}
            onClick={onStartRest}
            className="mt-1.5 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--surface-alt)] px-2.5 text-sm font-extrabold transition-transform active:scale-95"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5 text-[var(--accent)]"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
            >
              <circle cx="12" cy="13" r="8" />
              <path d="M12 9v4l2.5 2.5M9 2.5h6" />
            </svg>
            休息 {exercise.restLabel}
            <span className="font-black text-[var(--accent)]">開始</span>
          </button>
          <p className="mt-1 text-xs font-bold text-[var(--dim)]">撳左邊張相睇示範片</p>
        </div>
      </div>

      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-[var(--dim)]">
        <span>起始重量</span>
        {exercise.weightGroups.map((group) => (
          <span key={group.key} className="inline-flex items-center gap-1.5">
            {group.label && <span>{group.label}</span>}
            <span className="text-[var(--text)]">{weightLabel(group)}</span>
            {group.trial && (
              <span className="rounded-md bg-[var(--trial-bg)] px-1.5 py-0.5 text-xs font-extrabold text-[var(--trial)]">
                試重量
              </span>
            )}
          </span>
        ))}
        {exercise.weightGroups.some((group) => !group.bodyweight) && (
          <span>· 撳每組重量可逐組改</span>
        )}
      </p>

      {exercise.priorSuggestion && (
        <SuggestionPanel
          key={`prior-${exercise.priorSuggestion.basedOnDate}-${exercise.priorSuggestion.kind}-${exercise.priorSuggestion.groups.map((g) => g.weightKg).join("-")}`}
          suggestion={exercise.priorSuggestion}
          title="今次建議"
          acceptedText="✓ 已跟上次建議，起始重量已經更新。"
          saving={suggestionSaving}
          onAccept={onApplyPrior}
        />
      )}

      <div className="mt-1 divide-y divide-[var(--border)]">
        {exercise.sets.map((set) => (
          <SetRow
            key={`${dayKey}-${exercise.key}-${set.index}`}
            exercise={exercise}
            set={set}
            locked={locked}
            onToggle={() => onToggle(set.index, !set.done)}
            onReps={(reps) => onReps(set.index, reps)}
            onEditWeight={onEditWeight}
          />
        ))}
      </div>

      {exerciseDone && (
        <div className="mt-2">
          <p className="text-sm font-extrabold">
            今次感覺點？
            <span className="ml-1.5 text-sm font-bold text-[var(--dim)]">
              撳一下，幫你計下次重量（唔撳都得）
            </span>
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                { key: "light", label: "太輕" },
                { key: "good", label: "啱啱好" },
                { key: "heavy", label: "太重" },
              ] as const
            ).map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={exercise.effort === option.key}
                aria-label={`${exercise.name} 今次${option.label}`}
                onClick={() =>
                  onEffort(exercise.effort === option.key ? null : option.key)
                }
                className={`h-11 rounded-xl border-2 text-base font-black transition-transform active:scale-95 ${
                  exercise.effort === option.key
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border-[var(--border)] bg-[var(--surface-alt)] text-[var(--text)]"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {exercise.nextSuggestion && (
            <SuggestionPanel
              key={`next-${exercise.nextSuggestion.basedOnDate}-${exercise.nextSuggestion.kind}-${exercise.effort ?? "none"}-${exercise.nextSuggestion.groups.map((g) => g.weightKg).join("-")}`}
              suggestion={exercise.nextSuggestion}
              title="下次建議"
              acceptedText="✓ 已接受，下次做呢個動作會自動用呢個重量。"
              saving={suggestionSaving}
              onAccept={onAcceptNext}
            />
          )}
        </div>
      )}
    </section>
  );
}

function SetRow({
  exercise,
  set,
  locked,
  onToggle,
  onReps,
  onEditWeight,
}: {
  exercise: Exercise;
  set: PlanSet;
  locked: boolean;
  onToggle: () => void;
  onReps: (reps: number | null) => void;
  onEditWeight: (set: PlanSet, group: WeightGroup) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const group = exercise.weightGroups.find((g) => g.key === set.groupKey);
  const unitLabel = exercise.unit === "seconds" ? "秒" : "下";
  const step = exercise.unit === "seconds" ? 5 : 1;
  const setName = `第 ${set.index + 1} 組`;

  const commitDraft = () => {
    if (draft === null) return;
    const trimmed = draft.trim();
    setDraft(null);
    if (trimmed === "") {
      if (set.reps !== null) onReps(null);
      return;
    }
    const value = Number.parseInt(trimmed, 10);
    if (Number.isNaN(value) || value < 0) return;
    if (value !== set.reps) onReps(value);
  };

  const stepReps = (direction: 1 | -1) => {
    setDraft(null);
    if (set.reps === null) {
      onReps(direction === 1 ? set.targetMin : Math.max(0, set.targetMin - step));
    } else {
      onReps(Math.max(0, set.reps + direction * step));
    }
  };

  return (
    <div
      className={`-mx-1.5 flex items-center gap-2 rounded-xl px-1.5 py-1.5 transition-colors duration-300 ${
        set.done ? "bg-[var(--accent-soft)]" : ""
      }`}
    >
      <button
        type="button"
        aria-pressed={set.done}
        aria-label={
          set.done
            ? `取消 ${exercise.name} ${setName} 完成`
            : `剔 ${exercise.name} ${setName} 完成`
        }
        onClick={onToggle}
        disabled={locked}
        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-[3px] transition-all duration-200 active:scale-90 ${
          set.done
            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-[0_0_16px_rgba(184,245,61,0.45)]"
            : "border-[var(--dim)] bg-[var(--bg)] text-transparent"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={`h-8 w-8 transition-transform duration-300 [transition-timing-function:cubic-bezier(0.34,1.8,0.64,1)] ${
            set.done ? "scale-100" : "scale-50"
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 12.5 L9.5 18 L20 6" />
        </svg>
      </button>

      <div className="min-w-0 flex-1">
        <p
          className={`truncate text-base leading-tight font-extrabold ${
            set.done ? "text-[var(--dim)] line-through decoration-2" : ""
          }`}
        >
          {setName}
          <span className="ml-1.5 text-sm font-bold text-[var(--dim)] no-underline">
            {set.targetLabel}
          </span>
        </p>
        {group?.bodyweight ? (
          <span className="mt-1 inline-flex h-9 items-center rounded-lg bg-[var(--surface-alt)] px-2 text-sm font-extrabold">
            自身體重
          </span>
        ) : group ? (
          <button
            type="button"
            aria-label={`改 ${exercise.name} ${setName} 重量，而家 ${setWeightLabel(set.weightKg, group.perHand)}，只改呢一組`}
            onClick={() => onEditWeight(set, group)}
            disabled={locked}
            className={`mt-1 inline-flex h-9 max-w-full items-center gap-1.5 rounded-lg border-2 px-2 text-sm font-extrabold whitespace-nowrap ${
              set.hasWeightOverride
                ? "border-[var(--accent)] bg-[var(--surface-alt)] text-[var(--accent)]"
                : "border-[var(--border)]"
            }`}
          >
            <span className="truncate">
              {set.weightKg === null ? "揀重量" : setWeightLabel(set.weightKg, group.perHand)}
            </span>
            {!locked && (
              <span aria-hidden="true" className="shrink-0 text-sm font-bold text-[var(--dim)]">
                改
              </span>
            )}
          </button>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label={`減少 ${exercise.name} ${setName} ${unitLabel}數`}
          onClick={() => stepReps(-1)}
          disabled={locked}
          className="h-11 w-9 rounded-lg bg-[var(--surface-alt)] text-xl leading-none font-black transition-transform active:scale-90"
        >
          −
        </button>
        <input
          {...FIELDS.setSetReps.reps}
          aria-label={`${exercise.name} ${setName} 做咗幾多${unitLabel}`}
          inputMode="numeric"
          disabled={locked}
          placeholder={unitLabel}
          value={draft ?? (set.reps === null ? "" : String(set.reps))}
          onChange={(event) => setDraft(event.target.value.replace(/[^0-9]/g, ""))}
          onFocus={(event) => event.target.select()}
          onBlur={commitDraft}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className="h-11 w-10 rounded-lg border-2 border-[var(--border)] bg-[var(--bg)] text-center text-base font-black text-[var(--text)] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button
          type="button"
          aria-label={`增加 ${exercise.name} ${setName} ${unitLabel}數`}
          onClick={() => stepReps(1)}
          disabled={locked}
          className="h-11 w-9 rounded-lg bg-[var(--surface-alt)] text-xl leading-none font-black transition-transform active:scale-90"
        >
          +
        </button>
      </div>
    </div>
  );
}

function RestTimerBar({
  timer,
  onTogglePause,
  onAdd30,
  onReset,
  onClose,
}: {
  timer: RestTimerState;
  onTogglePause: () => void;
  onAdd30: () => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const { finished, running } = timer;
  const buttonClass = `h-11 rounded-xl text-base font-black transition-transform active:scale-95 ${
    finished
      ? "bg-black/20 text-[var(--on-accent)]"
      : "bg-[var(--surface-alt)] text-[var(--text)]"
  }`;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-safe">
      <div
        role="timer"
        aria-label={`休息計時 ${timer.exerciseName}`}
        className={`pointer-events-auto mx-auto mb-2 w-full max-w-2xl rounded-2xl border-2 p-3 shadow-[0_18px_44px_rgba(0,0,0,0.6)] ${
          finished
            ? "completion-pop border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
            : "border-[var(--accent)] bg-[var(--surface)] text-[var(--text)]"
        }`}
      >
        <div className="flex items-center gap-2">
          <p className="shrink-0 text-5xl leading-none font-black tracking-tight tabular-nums">
            {formatCountdown(timer.remainingSeconds)}
          </p>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base leading-tight font-black">
              {finished ? "休息完，下一組！" : running ? "休息中" : "已暫停"}
            </p>
            <p
              className={`truncate font-bold ${
                finished ? "text-[var(--on-accent)]/75" : "text-[var(--dim)]"
              }`}
            >
              {finished ? "夠鐘喇，開下一組" : timer.exerciseName}
            </p>
            <p className="sr-only" aria-live="polite">
              {finished ? "休息完，下一組" : ""}
            </p>
          </div>
          <button
            type="button"
            aria-label="關閉休息計時"
            onClick={onClose}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-black transition-transform active:scale-90 ${
              finished ? "bg-black/20" : "bg-[var(--surface-alt)]"
            }`}
          >
            ✕
          </button>
        </div>

        <div
          aria-hidden="true"
          className={`mt-2 h-2 overflow-hidden rounded-full ${
            finished ? "bg-black/20" : "bg-[var(--surface-alt)]"
          }`}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-linear ${
              finished ? "bg-[var(--on-accent)]" : "bg-[var(--accent)]"
            }`}
            style={{
              width: `${timer.totalSeconds === 0 ? 0 : (timer.remainingSeconds / timer.totalSeconds) * 100}%`,
            }}
          />
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2">
          {finished ? (
            <button
              type="button"
              aria-label="休息多 30 秒"
              onClick={onAdd30}
              className={buttonClass}
            >
              +30秒
            </button>
          ) : (
            <button
              type="button"
              aria-label={running ? "暫停休息計時" : "繼續休息計時"}
              onClick={onTogglePause}
              className={buttonClass}
            >
              {running ? "暫停" : "繼續"}
            </button>
          )}
          {finished ? (
            <button
              type="button"
              aria-label="重設休息計時"
              onClick={onReset}
              className={buttonClass}
            >
              重設
            </button>
          ) : (
            <button
              type="button"
              aria-label="休息加 30 秒"
              onClick={onAdd30}
              className={buttonClass}
            >
              +30秒
            </button>
          )}
          {finished ? (
            <button
              type="button"
              aria-label="關閉休息計時，開始下一組"
              onClick={onClose}
              className={buttonClass}
            >
              下一組
            </button>
          ) : (
            <button
              type="button"
              aria-label="重設休息計時"
              onClick={onReset}
              className={buttonClass}
            >
              重設
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function WeightEditor({
  editing,
  saving,
  onClose,
  onSave,
}: {
  editing: EditingWeight;
  saving: boolean;
  onClose: () => void;
  onSave: (weightKg: number | null) => void;
}) {
  const [draft, setDraft] = useState(editing.weightKg === null ? "" : String(editing.weightKg));
  const [error, setError] = useState("");

  const adjust = (delta: number) => {
    const current = Number.parseFloat(draft);
    const base = Number.isNaN(current) ? 0 : current;
    const next = Math.max(0, Math.round((base + delta) * 10) / 10);
    setDraft(String(next));
    setError("");
  };

  const save = () => {
    const value = Number.parseFloat(draft);
    if (draft.trim() === "" || Number.isNaN(value) || value < 0) {
      setError("入返個重量先，例如 25 或 27.5。");
      return;
    }
    onSave(Math.round(value * 10) / 10);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`改 ${editing.exerciseName} 第 ${editing.setIndex + 1} 組重量`}
        className="w-full max-w-md rounded-t-3xl border-t-4 border-[var(--accent)] bg-[var(--surface)] p-4 pb-safe text-[var(--text)] shadow-2xl sm:rounded-3xl sm:border-2"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="text-2xl leading-tight font-black tracking-tight">
          {editing.exerciseName}
          <span className="ml-2 text-[var(--accent)]">第 {editing.setIndex + 1} 組</span>
        </h2>
        <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">
          只改呢一組，其他組唔會變。
          {editing.trial ? "試重量，揀個做得順嘅。" : ""}
          {editing.perHand ? "（每邊計）" : ""}
        </p>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            aria-label="重量減 0.5 kg"
            onClick={() => adjust(-0.5)}
            className="h-12 w-12 shrink-0 rounded-xl bg-[var(--surface-alt)] text-2xl leading-none font-extrabold"
          >
            −
          </button>
          <div className="relative flex-1">
            <input
              {...FIELDS.setSetWeight.weightKg}
              aria-label="新重量，kg"
              inputMode="decimal"
              placeholder="輸入 kg"
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value.replace(/[^0-9.]/g, ""));
                setError("");
              }}
              onFocus={(event) => event.target.select()}
              onKeyDown={(event) => {
                if (event.key === "Enter") save();
              }}
              className="h-12 w-full rounded-xl border-2 border-[var(--border)] bg-transparent pr-12 text-center text-xl font-extrabold text-[var(--text)] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-lg font-extrabold text-[var(--dim)]"
            >
              kg
            </span>
          </div>
          <button
            type="button"
            aria-label="重量加 0.5 kg"
            onClick={() => adjust(0.5)}
            className="h-12 w-12 shrink-0 rounded-xl bg-[var(--surface-alt)] text-2xl leading-none font-extrabold"
          >
            +
          </button>
        </div>

        {draft.trim() === "" ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {[15, 20, 25, 30, 35, 40].map((quick) => (
              <button
                key={quick}
                type="button"
                aria-label={`揀 ${quick} kg`}
                onClick={() => setDraft(String(quick))}
                className="h-11 flex-1 rounded-xl border-2 border-[var(--border)] px-2 text-sm font-extrabold"
              >
                {quick} kg
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-4 gap-2">
            {[-2, -1, 1, 2].map((delta) => (
              <button
                key={delta}
                type="button"
                aria-label={`重量${delta > 0 ? "加" : "減"} ${Math.abs(delta)} kg`}
                onClick={() => adjust(delta)}
                className="h-11 rounded-xl bg-[var(--surface-alt)] text-sm font-extrabold"
              >
                {delta > 0 ? `+${delta}` : delta} kg
              </button>
            ))}
          </div>
        )}

        {error && (
          <p role="alert" className="mt-3 font-bold text-[var(--danger)]">
            {error}
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl border-2 border-[var(--border)] text-base font-extrabold"
          >
            取消
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="h-11 rounded-xl bg-[var(--accent)] text-base font-extrabold text-[var(--on-accent)] disabled:opacity-60"
          >
            {saving ? "儲存緊…" : "儲存重量"}
          </button>
        </div>

        {editing.hasWeightOverride && (
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(null)}
            className="mt-2 h-11 w-full rounded-xl text-sm font-extrabold text-[var(--dim)] underline underline-offset-4 disabled:opacity-60"
          >
            {editing.defaultWeightKg === null
              ? "清除重量，變返自己揀"
              : `用返起始重量 ${formatWeight(editing.defaultWeightKg)}${editing.perHand ? "/邊" : ""}`}
          </button>
        )}
      </div>
    </div>
  );
}

type HistoryMode = "day" | "week" | "month";

function summarize(sessions: HistorySession[]): {
  finished: number;
  sets: number;
  reps: number;
  volumeKg: number;
} {
  return {
    finished: sessions.filter((s) => s.status === "finished").length,
    sets: sessions.reduce((sum, s) => sum + s.setsDone, 0),
    reps: sessions.reduce((sum, s) => sum + s.totalReps, 0),
    volumeKg: sessions.reduce((sum, s) => sum + s.totalVolumeKg, 0),
  };
}

function formatVolume(volumeKg: number): string {
  return `${Math.round(volumeKg).toLocaleString("en-GB")} kg`;
}

/** Monday (YYYY-MM-DD) of the week a session date falls in. */
function weekStartKey(key: string): string {
  const date = parseDateKey(key);
  return dateKey(addDays(date, -((date.getDay() + 6) % 7)));
}

function groupSessions(
  sessions: HistorySession[],
  keyOf: (session: HistorySession) => string,
): { key: string; sessions: HistorySession[] }[] {
  const groups = new Map<string, HistorySession[]>();
  for (const session of sessions) {
    const key = keyOf(session);
    const list = groups.get(key) ?? [];
    list.push(session);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, list]) => ({ key, sessions: list }));
}

function HistoryStats({ sessions }: { sessions: HistorySession[] }) {
  const stats = summarize(sessions);
  const items = [
    { label: "完成課數", value: `${stats.finished} 課` },
    { label: "總組數", value: `${stats.sets} 組` },
    { label: "總下數", value: `${stats.reps.toLocaleString("en-GB")} 下` },
    { label: "總訓練量", value: formatVolume(stats.volumeKg) },
  ];
  return (
    <div className="grid grid-cols-4 gap-2">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-xl bg-[var(--surface-alt)] px-1 py-2 text-center"
        >
          <p className="truncate text-base leading-tight font-black text-[var(--accent)] sm:text-xl">
            {item.value}
          </p>
          <p className="mt-0.5 text-[11px] leading-tight font-bold text-[var(--dim)]">
            {item.label}
          </p>
        </div>
      ))}
    </div>
  );
}

function SessionRow({
  session,
  selected,
  onSelect,
}: {
  session: HistorySession;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={selected}
      aria-label={`睇 ${fullDateLabel(session.date)} ${session.dayName} 詳情，已完成 ${session.setsDone} / ${session.setsTotal} 組`}
      onClick={onSelect}
      className={`w-full rounded-[var(--radius)] border-2 bg-[var(--surface)] p-3 text-left shadow-[0_14px_34px_rgba(0,0,0,0.45)] transition-transform active:scale-[0.99] ${
        selected ? "border-[var(--accent)]" : "border-[var(--border)]"
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate text-lg leading-tight font-black tracking-tight uppercase">
            {session.dayName}
            <span className="ml-2 text-base font-extrabold text-[var(--dim)] normal-case">
              {fullDateLabel(session.date)}
            </span>
          </span>
          <span className="mt-1 block font-bold text-[var(--dim)]">
            {session.setsDone}/{session.setsTotal} 組 · {session.totalReps} 下 ·{" "}
            {formatVolume(session.totalVolumeKg)}
          </span>
        </span>
        <span
          className={`shrink-0 rounded-lg px-2 py-1 text-xs font-black ${
            session.status === "finished"
              ? "bg-[var(--accent)] text-[var(--on-accent)]"
              : "bg-[var(--trial-bg)] text-[var(--trial)]"
          }`}
        >
          {session.status === "finished" ? "✓ 已完成" : "未完成"}
        </span>
      </span>
    </button>
  );
}

function SessionDetailPanel({
  detail,
  loading,
  onShowVideo,
}: {
  detail: SessionDetail | undefined;
  loading: boolean;
  onShowVideo: (exercise: Exercise) => void;
}) {
  if (loading || !detail) {
    return (
      <p className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 font-bold text-[var(--dim)]">
        載入緊詳情…
      </p>
    );
  }
  return (
    <section
      aria-label={`${fullDateLabel(detail.date)} ${detail.dayName} 詳情`}
      className="rounded-[var(--radius)] border-2 border-[var(--accent)] bg-[var(--surface)] p-3"
    >
      <h3 className="text-lg leading-tight font-black tracking-tight uppercase">
        {detail.dayName}
        <span className="ml-2 text-base font-extrabold text-[var(--dim)] normal-case">
          {fullDateLabel(detail.date)} · {detail.status === "finished" ? "已完成" : "未完成"}
        </span>
      </h3>
      <div className="mt-2 divide-y divide-[var(--border)]">
        {detail.exercises.map((exercise) => {
          const image = EXERCISE_IMAGES[exercise.key];
          return (
            <div key={exercise.key} className="py-2">
              <div className="flex items-center gap-2">
                {image && (
                  <button
                    type="button"
                    aria-label={`睇 ${exercise.name} 正確姿勢示範片`}
                    onClick={() => onShowVideo(exercise)}
                    className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] active:scale-95"
                  >
                    <img
                      src={image}
                      alt={`${exercise.name} ${exercise.cantonese} 示範`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute right-0.5 bottom-0.5 flex h-5 w-5 items-center justify-center rounded-md bg-[var(--accent)] text-[10px] font-black text-[var(--on-accent)]"
                    >
                      ▶
                    </span>
                  </button>
                )}
                <p className="min-w-0 font-black">
                  {exercise.name}
                  <span className="block truncate text-sm font-bold text-[var(--dim)]">
                    {exercise.cantonese} · 目標 {exercise.targetLabel}
                  </span>
                </p>
              </div>
              <ul className="mt-2 flex flex-col gap-1">
                {exercise.sets.map((set) => {
                  const group = exercise.weightGroups.find((g) => g.key === set.groupKey);
                  const unitLabel = exercise.unit === "seconds" ? "秒" : "下";
                  const weightText = group?.bodyweight
                    ? "自身體重"
                    : set.weightKg === null
                      ? "未揀重量"
                      : setWeightLabel(set.weightKg, group?.perHand ?? false);
                  return (
                    <li
                      key={set.index}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm font-bold ${
                        set.done
                          ? "bg-[var(--accent-soft)]"
                          : "text-[var(--dim)]"
                      }`}
                    >
                      <span>
                        <span
                          aria-hidden="true"
                          className={set.done ? "font-black text-[var(--accent)]" : ""}
                        >
                          {set.done ? "✓ " : "— "}
                        </span>
                        第 {set.index + 1} 組
                      </span>
                      <span>
                        {set.done
                          ? `${weightText} × ${set.reps ?? 0} ${unitLabel}`
                          : "未做"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function MonthCalendar({
  monthKey,
  sessions,
  selectedDate,
  onSelect,
}: {
  monthKey: string;
  sessions: HistorySession[];
  selectedDate: string | null;
  onSelect: (session: HistorySession) => void;
}) {
  const [year = 1970, month = 1] = monthKey.split("-").map(Number);
  const first = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const leadingBlanks = (first.getDay() + 6) % 7;
  const byDate = new Map(sessions.map((s) => [s.date, s]));
  const cells: (number | null)[] = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  return (
    <div>
      <div
        aria-hidden="true"
        className="grid grid-cols-7 gap-1 text-center text-xs font-extrabold text-[var(--dim)]"
      >
        {["一", "二", "三", "四", "五", "六", "日"].map((label) => (
          <span key={label} className="py-1">
            {label}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((dayOfMonth, index) => {
          if (dayOfMonth === null) return <span key={`blank-${index}`} aria-hidden="true" />;
          const key = dateKey(new Date(year, month - 1, dayOfMonth));
          const session = byDate.get(key);
          if (!session) {
            return (
              <span
                key={key}
                aria-hidden="true"
                className="flex h-10 items-center justify-center rounded-lg text-sm font-bold text-[var(--dim)]"
              >
                {dayOfMonth}
              </span>
            );
          }
          const selected = selectedDate === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={selected}
              aria-label={`睇 ${fullDateLabel(key)} ${session.dayName} 詳情`}
              onClick={() => onSelect(session)}
              className={`flex h-10 flex-col items-center justify-center rounded-lg text-sm leading-none font-black transition-transform active:scale-90 ${
                session.status === "finished"
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border-2 border-[var(--trial)] text-[var(--trial)]"
              } ${selected ? "ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--surface)]" : ""}`}
            >
              <span>{dayOfMonth}</span>
              <span aria-hidden="true" className="mt-0.5 text-[9px] font-extrabold uppercase">
                {session.dayName.replace("Upper ", "U").replace("Lower ", "L")}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function HistoryView({ onShowVideo }: { onShowVideo: (exercise: Exercise) => void }) {
  const [mode, setMode] = useState<HistoryMode>("day");
  const [selected, setSelected] = useState<{ date: string; dayKey: string } | null>(null);

  const historyQuery = useQuery({
    queryKey: ["history"],
    queryFn: () => api.getHistory({}),
  });
  const detailQuery = useQuery({
    queryKey: ["session-detail", selected?.date ?? "", selected?.dayKey ?? ""],
    queryFn: () =>
      api.getSessionDetail({ date: selected?.date ?? "", dayKey: selected?.dayKey ?? "" }),
    enabled: selected !== null,
  });

  const toggleSelect = (session: HistorySession) => {
    setSelected((current) =>
      current?.date === session.date && current?.dayKey === session.dayKey
        ? null
        : { date: session.date, dayKey: session.dayKey },
    );
  };
  const isSelected = (session: HistorySession) =>
    selected?.date === session.date && selected?.dayKey === session.dayKey;
  const detailFor = (session: HistorySession) =>
    isSelected(session) ? (
      <SessionDetailPanel detail={detailQuery.data} loading={detailQuery.isPending} onShowVideo={onShowVideo} />
    ) : null;

  if (historyQuery.isPending) {
    return <p className="py-6 text-center text-lg font-bold">載入緊歷史記錄…</p>;
  }
  if (historyQuery.isError || !historyQuery.data) {
    return (
      <div className="flex flex-col items-center gap-4 py-6">
        <p className="text-center text-lg font-bold">載入唔到歷史記錄，檢查網絡再試。</p>
        <button
          type="button"
          onClick={() => historyQuery.refetch()}
          className="h-12 rounded-2xl bg-[var(--accent)] px-8 text-lg font-extrabold text-[var(--on-accent)]"
        >
          再試一次
        </button>
      </div>
    );
  }

  const sessions = historyQuery.data.sessions;

  return (
    <div>
      <nav aria-label="歷史記錄睇法" className="grid grid-cols-3 gap-2">
        {(
          [
            { key: "day", label: "每日" },
            { key: "week", label: "每週" },
            { key: "month", label: "每月" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={mode === tab.key}
            aria-label={`用${tab.label}睇歷史記錄`}
            onClick={() => setMode(tab.key)}
            className={`h-11 rounded-xl border-2 text-base font-black transition-transform active:scale-95 ${
              mode === tab.key
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {sessions.length === 0 ? (
        <div className="mt-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 text-center">
          <p className="text-2xl font-black">未有記錄</p>
          <p className="mt-2 font-bold text-[var(--dim)]">
            做完第一課，撳「完成今日訓練」之後，成課會按日期存喺呢度，之後每星期、每個月都翻睇到。
          </p>
        </div>
      ) : mode === "day" ? (
        <div className="mt-3 flex flex-col gap-2">
          <p className="font-bold text-[var(--dim)]">
            共 {sessions.length} 課記錄，撳一課睇每個動作嘅重量同下數。
          </p>
          {sessions.map((session) => (
            <div key={`${session.date}-${session.dayKey}`} className="flex flex-col gap-2">
              <SessionRow
                session={session}
                selected={isSelected(session)}
                onSelect={() => toggleSelect(session)}
              />
              {detailFor(session)}
            </div>
          ))}
        </div>
      ) : mode === "week" ? (
        <div className="mt-3 flex flex-col gap-2.5">
          {groupSessions(sessions, (s) => weekStartKey(s.date)).map((group) => {
            const monday = parseDateKey(group.key);
            const sunday = addDays(monday, 6);
            return (
              <section
                key={group.key}
                aria-label={`${dateLabel(monday)} 至 ${dateLabel(sunday)} 嗰週總結`}
                className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[0_14px_34px_rgba(0,0,0,0.45)]"
              >
                <h3 className="text-lg font-black tracking-tight">
                  {dateLabel(monday)} – {dateLabel(sunday)} 嗰週
                </h3>
                <div className="mt-3">
                  <HistoryStats sessions={group.sessions} />
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  {group.sessions.map((session) => (
                    <div
                      key={`${session.date}-${session.dayKey}`}
                      className="flex flex-col gap-2"
                    >
                      <SessionRow
                        session={session}
                        selected={isSelected(session)}
                        onSelect={() => toggleSelect(session)}
                      />
                      {detailFor(session)}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          {groupSessions(sessions, (s) => s.date.slice(0, 7)).map((group) => {
            const [year = "", month = ""] = group.key.split("-");
            return (
              <section
                key={group.key}
                aria-label={`${year}年${Number(month)}月總結`}
                className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[0_14px_34px_rgba(0,0,0,0.45)]"
              >
                <h3 className="text-lg font-black tracking-tight">
                  {year}年{Number(month)}月
                </h3>
                <div className="mt-3">
                  <HistoryStats sessions={group.sessions} />
                </div>
                <div className="mt-3">
                  <MonthCalendar
                    monthKey={group.key}
                    sessions={group.sessions}
                    selectedDate={selected?.date ?? null}
                    onSelect={toggleSelect}
                  />
                </div>
                <p className="mt-2 text-sm font-bold text-[var(--dim)]">
                  撳月曆入面有色嘅日子，睇嗰課每個動作嘅重量同下數。
                </p>
                <div className="mt-3 flex flex-col gap-2">
                  {group.sessions.map((session) => (
                    <div
                      key={`${session.date}-${session.dayKey}`}
                      className="flex flex-col gap-2"
                    >
                      <SessionRow
                        session={session}
                        selected={isSelected(session)}
                        onSelect={() => toggleSelect(session)}
                      />
                      {detailFor(session)}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
