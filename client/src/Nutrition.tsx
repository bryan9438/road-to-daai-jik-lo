import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import {
  popularFoods,
  recentMatchesQuery,
  searchFoods,
  type FoodItem,
} from "./foodDatabase";

const FIELDS = actionFields<typeof Actions>();

type Nutrition = ApiResponse<typeof api, "getNutrition">;
type Entry = Nutrition["entries"][number];
type DaySummary = Nutrition["days"][number];
type Phase = Nutrition["phases"][number];
type ScanItem = ApiResponse<typeof api, "scanFoodPhoto">["items"][number];
type Meal = Entry["meal"];
type RecentFood = Nutrition["recentFoods"][number];

/** A recent/frequent food as a selectable suggestion (grams parsed if known). */
function recentToFoodItem(recent: RecentFood): FoodItem {
  const gramsMatch = recent.amountLabel.match(/(\d+(?:\.\d+)?)\s*(g|ml)/i);
  return {
    name: recent.name,
    aliases: [],
    servingLabel: recent.amountLabel || "1 份",
    servingGrams: gramsMatch ? Number.parseFloat(gramsMatch[1] ?? "0") : 0,
    unit: gramsMatch?.[2]?.toLowerCase() === "ml" ? "ml" : "g",
    kcal: recent.kcal,
    proteinG: recent.proteinG,
    carbsG: recent.carbsG,
    fatG: recent.fatG,
    kind: "generic",
    timesLogged: recent.count,
  };
}

const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

const MEALS: { key: Meal; label: string }[] = [
  { key: "breakfast", label: "早餐" },
  { key: "lunch", label: "午餐" },
  { key: "dinner", label: "晚餐" },
  { key: "snack", label: "小食" },
];

/** Quick options for the photo-scan note; each maps to an AI instruction. */
const SCAN_CHIPS: { label: string; instruction: string }[] = [
  { label: "只食咗一部分", instruction: "成枱／成碟食物我只食咗一部分，唔好計晒全部" },
  { label: "去皮", instruction: "我去咗皮先食，用去皮後嘅營養同重量計" },
  { label: "冇食醬", instruction: "我冇食啲醬汁，唔好計醬" },
  { label: "同人分", instruction: "呢餐同人分嚟食，我食咗一半" },
];

function mealLabel(meal: Meal): string {
  return MEALS.find((m) => m.key === meal)?.label ?? meal;
}

/** Default meal by time of day; Bryan can change it before confirming. */
function defaultMeal(): Meal {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 17 && hour < 22) return "dinner";
  return "snack";
}

function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function dateLabel(key: string): string {
  const date = parseKey(key);
  return `${date.getDate()}/${date.getMonth() + 1} ${WEEKDAYS[date.getDay()] ?? ""}`;
}

function shortDate(key: string): string {
  const date = parseKey(key);
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((parseKey(toKey).getTime() - parseKey(fromKey).getTime()) / 86_400_000);
}

function fmt(value: number): string {
  return `${Math.round(value).toLocaleString("en-GB")}`;
}

function fmt1(value: number): string {
  return `${Math.round(value * 10) / 10}`;
}

/** Bryan's protein rule: body weight x 2.0 g/kg, whole grams. */
function proteinForWeight(bodyWeightKg: number): number {
  return Math.round(bodyWeightKg * 2.0);
}

type DraftEntry = {
  name: string;
  amountLabel: string;
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
};

const emptyDraft: DraftEntry = {
  name: "",
  amountLabel: "",
  kcal: "",
  proteinG: "",
  carbsG: "",
  fatG: "",
};

function draftFromEntry(entry: Entry): DraftEntry {
  return {
    name: entry.name,
    amountLabel: entry.amountLabel,
    kcal: String(entry.kcal),
    proteinG: String(entry.proteinG),
    carbsG: String(entry.carbsG),
    fatG: String(entry.fatG),
  };
}

function parseDraft(draft: DraftEntry): {
  name: string;
  amountLabel: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
} | null {
  const numbers = [draft.kcal, draft.proteinG, draft.carbsG, draft.fatG].map((value) =>
    value.trim() === "" ? 0 : Number.parseFloat(value),
  );
  if (!draft.name.trim() || numbers.some((value) => Number.isNaN(value) || value < 0)) {
    return null;
  }
  const [kcal = 0, proteinG = 0, carbsG = 0, fatG = 0] = numbers;
  return {
    name: draft.name.trim(),
    amountLabel: draft.amountLabel.trim(),
    kcal,
    proteinG,
    carbsG,
    fatG,
  };
}

/** Resize a picked/taken photo to a JPEG the scan action accepts. */
async function photoToJpeg(file: File): Promise<{ dataBase64: string; mimeType: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("讀唔到呢張相，試下另一張。");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  const dataBase64 = dataUrl.split(",")[1] ?? "";
  if (!dataBase64) throw new Error("讀唔到呢張相，試下另一張。");
  return { dataBase64, mimeType: "image/jpeg" };
}

type EditableScanItem = ScanItem & {
  baseGrams: number;
  baseKcal: number;
  baseProteinG: number;
  baseCarbsG: number;
  baseFatG: number;
};

const inputClass =
  "h-11 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--bg)] px-2.5 text-base font-bold text-[var(--text)]";
const labelClass = "block text-xs font-extrabold text-[var(--dim)]";

function MealPicker({
  value,
  onChange,
  ariaPrefix,
}: {
  value: Meal;
  onChange: (meal: Meal) => void;
  ariaPrefix: string;
}) {
  return (
    <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={`${ariaPrefix}邊一餐`}>
      {MEALS.map((meal) => (
        <button
          key={meal.key}
          type="button"
          aria-pressed={value === meal.key}
          aria-label={`${ariaPrefix}${meal.label}`}
          onClick={() => onChange(meal.key)}
          className={`h-10 rounded-lg border-2 text-sm font-black active:scale-95 ${
            value === meal.key
              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
              : "border-[var(--border)] bg-[var(--surface-alt)] text-[var(--text)]"
          }`}
        >
          {meal.label}
        </button>
      ))}
    </div>
  );
}

function ProteinModePicker({
  override,
  onChange,
  ariaPrefix,
}: {
  override: boolean;
  onChange: (override: boolean) => void;
  ariaPrefix: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={`${ariaPrefix}蛋白質點計`}>
      {(
        [
          { value: false, label: "自動：體重 × 2.0" },
          { value: true, label: "手動設定" },
        ] as const
      ).map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={override === option.value}
          aria-label={`${ariaPrefix}蛋白質${option.label}`}
          onClick={() => onChange(option.value)}
          className={`h-10 rounded-lg border-2 text-sm font-black active:scale-95 ${
            override === option.value
              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
              : "border-[var(--border)] bg-[var(--surface-alt)] text-[var(--text)]"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function NutritionView() {
  const queryClient = useQueryClient();
  const todayKey = dateKey(new Date());
  const [date, setDate] = useState(todayKey);
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [formMeal, setFormMeal] = useState<Meal>(defaultMeal);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<DraftEntry>(emptyDraft);
  const [formError, setFormError] = useState("");
  // MyFitnessPal-style food search: live suggestions as Bryan types
  // ("hue" -> Huel Black Edition...), recent/frequent foods first.
  const [foodQuery, setFoodQuery] = useState("");
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [servings, setServings] = useState("1");
  const [gramsInput, setGramsInput] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [showTargets, setShowTargets] = useState(false);
  const [targetDraft, setTargetDraft] = useState({
    kcal: "",
    bodyWeightKg: "",
    proteinG: "",
    proteinOverride: false,
  });
  const [historyMode, setHistoryMode] = useState<"day" | "week" | "month">("day");
  const [scanMeal, setScanMeal] = useState<Meal>(defaultMeal);
  const [scanPreview, setScanPreview] = useState<string | null>(null);
  const [scanItems, setScanItems] = useState<EditableScanItem[] | null>(null);
  const [scanNote, setScanNote] = useState("");
  // Bryan's own note for the photo scan (typed before or after scanning),
  // e.g. 成枱食物我只食咗 3 隻雞翼，而且去咗皮. Quick chips + free text are
  // composed into one instruction the AI applies on top of the picture.
  const [showScanPanelFor, setShowScanPanelFor] = useState<Meal | null>(null);
  const [scanNoteInput, setScanNoteInput] = useState("");
  const [scanChips, setScanChips] = useState<string[]>([]);
  const [scanAppliedNote, setScanAppliedNote] = useState("");
  const [lastScanPhoto, setLastScanPhoto] = useState<{
    dataBase64: string;
    mimeType: string;
  } | null>(null);
  const [editingPhaseKey, setEditingPhaseKey] = useState<Phase["key"] | null>(null);
  const [phaseDraft, setPhaseDraft] = useState({
    startDate: "",
    endDate: "",
    kcal: "",
    proteinG: "",
    proteinOverride: false,
  });
  const [phaseError, setPhaseError] = useState("");
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLElement>(null);
  const scanRef = useRef<HTMLElement>(null);

  const query = useQuery({
    queryKey: ["nutrition", date],
    queryFn: () => api.getNutrition({ date }),
  });

  useEffect(() => {
    if (showForm) formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [showForm, editingId, formMeal]);

  useEffect(() => {
    if (scanItems && scanItems.length > 0) {
      scanRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [scanItems]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["nutrition"] });
  const failed = () => setNotice("儲存唔到，檢查網絡再試一次。");

  /** Chips + free text as one instruction for the scan AI. */
  const composedScanNote = () =>
    [
      ...SCAN_CHIPS.filter((chip) => scanChips.includes(chip.label)).map(
        (chip) => chip.instruction,
      ),
      scanNoteInput.trim(),
    ]
      .filter(Boolean)
      .join("；");

  const resetScanNote = () => {
    setScanNoteInput("");
    setScanChips([]);
    setScanAppliedNote("");
    setLastScanPhoto(null);
    setShowScanPanelFor(null);
  };

  const resetFoodSearch = () => {
    setFoodQuery("");
    setSelectedFood(null);
    setServings("1");
    setGramsInput("");
  };

  /** Fill the entry from a suggestion at the given number of servings. */
  const applyFoodQuantity = (food: FoodItem, servingCount: number, amountLabel?: string) => {
    const scale = (value: number) => String(Math.round(value * servingCount * 10) / 10);
    setDraft({
      name: food.name,
      amountLabel:
        amountLabel ??
        (servingCount === 1
          ? food.servingLabel
          : `${fmt1(servingCount)} × ${food.servingLabel}`),
      kcal: String(Math.round(food.kcal * servingCount)),
      proteinG: scale(food.proteinG),
      carbsG: scale(food.carbsG),
      fatG: scale(food.fatG),
    });
    setFormError("");
  };

  const pickSuggestion = (food: FoodItem) => {
    setSelectedFood(food);
    setServings("1");
    setGramsInput(food.servingGrams > 0 ? String(food.servingGrams) : "");
    applyFoodQuantity(food, 1);
  };

  const changeServings = (value: string) => {
    setServings(value);
    if (!selectedFood) return;
    const count = Number.parseFloat(value);
    if (Number.isNaN(count) || count <= 0) return;
    if (selectedFood.servingGrams > 0) {
      setGramsInput(String(Math.round(selectedFood.servingGrams * count * 10) / 10));
    }
    applyFoodQuantity(selectedFood, count);
  };

  const changeGrams = (value: string) => {
    setGramsInput(value);
    if (!selectedFood || selectedFood.servingGrams <= 0) return;
    const grams = Number.parseFloat(value);
    if (Number.isNaN(grams) || grams <= 0) return;
    const count = grams / selectedFood.servingGrams;
    setServings(String(Math.round(count * 100) / 100));
    applyFoodQuantity(selectedFood, count, `${fmt1(grams)}${selectedFood.unit}`);
  };

  const addEntries = useMutation({
    mutationFn: (
      entries: (NonNullable<ReturnType<typeof parseDraft>> & {
        source: "manual" | "photo";
        meal: Meal;
      })[],
    ) => api.addNutritionEntries({ date, entries }),
    onSuccess: () => {
      setNotice("");
      setShowForm(false);
      setDraft(emptyDraft);
      resetFoodSearch();
      resetScanNote();
      setScanItems(null);
      setScanPreview(null);
      setScanNote("");
    },
    onError: failed,
    onSettled: invalidate,
  });

  const updateEntry = useMutation({
    mutationFn: (vars: {
      id: number;
      entry: NonNullable<ReturnType<typeof parseDraft>> & { meal: Meal };
    }) =>
      api.updateNutritionEntry({
        id: vars.id,
        entry: { ...vars.entry, source: "manual" },
      }),
    onSuccess: () => {
      setNotice("");
      setEditingId(null);
      setShowForm(false);
      setDraft(emptyDraft);
      resetFoodSearch();
    },
    onError: failed,
    onSettled: invalidate,
  });

  const deleteEntry = useMutation({
    mutationFn: (id: number) => api.deleteNutritionEntry({ id }),
    onSuccess: () => {
      setNotice("");
      setConfirmDeleteId(null);
    },
    onError: failed,
    onSettled: invalidate,
  });

  const saveTargets = useMutation({
    mutationFn: (vars: {
      kcal: number;
      proteinG: number;
      bodyWeightKg: number;
      proteinOverride: boolean;
    }) => api.setNutritionTargets({ date, ...vars }),
    onSuccess: () => {
      setNotice("");
      setShowTargets(false);
    },
    onError: failed,
    onSettled: invalidate,
  });

  const savePhase = useMutation({
    mutationFn: (vars: {
      key: Phase["key"];
      startDate: string;
      endDate: string | null;
      kcal: number;
      proteinG: number;
      proteinOverride: boolean;
    }) => api.updateNutritionPhase(vars),
    onSuccess: () => {
      setNotice("");
      setEditingPhaseKey(null);
      setPhaseError("");
    },
    onError: (error) =>
      setPhaseError(error instanceof Error ? error.message : "儲存唔到，檢查網絡再試一次。"),
    onSettled: invalidate,
  });

  const scan = useMutation({
    mutationFn: (vars: { dataBase64: string; mimeType: string; note?: string }) =>
      api.scanFoodPhoto(vars),
    onSuccess: (result) => {
      setNotice("");
      setScanNote(result.note);
      setScanAppliedNote(result.appliedNote);
      setScanItems(
        result.items.map((item) => ({
          ...item,
          baseGrams: item.portionGrams,
          baseKcal: item.kcal,
          baseProteinG: item.proteinG,
          baseCarbsG: item.carbsG,
          baseFatG: item.fatG,
        })),
      );
      if (result.items.length === 0) {
        setNotice("張相入面認唔到食物，試下影清楚啲，或者手動加。");
      }
    },
    onError: () => setNotice("掃描唔到，檢查網絡再試，或者手動加。"),
  });

  const onPickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setNotice("");
    setScanItems(null);
    setScanNote("");
    setScanAppliedNote("");
    setShowScanPanelFor(null);
    setScanPreview(URL.createObjectURL(file));
    try {
      const photo = await photoToJpeg(file);
      setLastScanPhoto(photo);
      const note = composedScanNote();
      scan.mutate(note ? { ...photo, note } : photo);
    } catch {
      setNotice("讀唔到呢張相，試下用 JPG 相，或者手動加。");
    }
  };

  /** Re-analyse the same photo with the (updated) note applied. */
  const rescanWithNote = () => {
    if (!lastScanPhoto) return;
    const note = composedScanNote();
    scan.mutate(note ? { ...lastScanPhoto, note } : lastScanPhoto);
  };

  if (query.isPending) {
    return <p className="py-6 text-center text-base font-bold">載入緊飲食記錄…</p>;
  }
  if (query.isError || !query.data) {
    return (
      <div className="flex flex-col items-center gap-3 py-6">
        <p className="text-center text-base font-bold">載入唔到飲食記錄，檢查網絡再試。</p>
        <button
          type="button"
          onClick={() => query.refetch()}
          className="h-12 rounded-xl bg-[var(--accent)] px-6 text-base font-extrabold text-[var(--on-accent)]"
        >
          再試一次
        </button>
      </div>
    );
  }

  const { entries, targets, days, phases, recentFoods } = query.data;
  const totals = entries.reduce(
    (sum, entry) => ({
      kcal: sum.kcal + entry.kcal,
      proteinG: sum.proteinG + entry.proteinG,
      carbsG: sum.carbsG + entry.carbsG,
      fatG: sum.fatG + entry.fatG,
    }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );
  const kcalLeft = targets.kcal - totals.kcal;
  const proteinLeft = targets.proteinG - totals.proteinG;
  const isToday = date === todayKey;

  const submitForm = () => {
    const parsed = parseDraft(draft);
    if (!parsed) {
      setFormError("食物名要填，數字要係 0 或以上。");
      return;
    }
    setFormError("");
    if (editingId !== null) {
      updateEntry.mutate({ id: editingId, entry: { ...parsed, meal: formMeal } });
    } else {
      addEntries.mutate([{ ...parsed, source: "manual", meal: formMeal }]);
    }
  };

  const openAddForm = (meal: Meal) => {
    if (showForm && editingId === null && formMeal === meal) {
      setShowForm(false);
      return;
    }
    setFormMeal(meal);
    setEditingId(null);
    setDraft(emptyDraft);
    resetFoodSearch();
    setFormError("");
    setShowForm(true);
  };

  const updateScanItem = (index: number, patch: Partial<EditableScanItem>) => {
    setScanItems((items) =>
      items
        ? items.map((item, i) => {
            if (i !== index) return item;
            const next = { ...item, ...patch };
            if (patch.portionGrams !== undefined && item.baseGrams > 0) {
              const ratio = patch.portionGrams / item.baseGrams;
              next.kcal = Math.round(item.baseKcal * ratio);
              next.proteinG = Math.round(item.baseProteinG * ratio * 10) / 10;
              next.carbsG = Math.round(item.baseCarbsG * ratio * 10) / 10;
              next.fatG = Math.round(item.baseFatG * ratio * 10) / 10;
            }
            return next;
          })
        : items,
    );
  };

  const confirmScan = () => {
    if (!scanItems || scanItems.length === 0) return;
    addEntries.mutate(
      scanItems.map((item) => ({
        name: item.name.trim() || "食物",
        amountLabel: `${fmt(item.portionGrams)}g`,
        kcal: item.kcal,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        source: "photo" as const,
        meal: scanMeal,
      })),
    );
  };

  const startEditPhase = (phase: Phase) => {
    setEditingPhaseKey(phase.key);
    setPhaseError("");
    setPhaseDraft({
      startDate: phase.startDate,
      endDate: phase.endDate ?? "",
      kcal: String(phase.kcalTarget),
      proteinG: String(phase.proteinTargetG),
      proteinOverride: phase.proteinOverride,
    });
  };

  const submitPhase = (phase: Phase) => {
    const kcal = Number.parseFloat(phaseDraft.kcal);
    const proteinG = Number.parseFloat(phaseDraft.proteinG);
    if (!phaseDraft.startDate) {
      setPhaseError("開始日期要填。");
      return;
    }
    if (phaseDraft.endDate && phaseDraft.endDate < phaseDraft.startDate) {
      setPhaseError("結束日期唔可以早過開始日期。");
      return;
    }
    if (Number.isNaN(kcal) || kcal <= 0 || (phaseDraft.proteinOverride && (Number.isNaN(proteinG) || proteinG <= 0))) {
      setPhaseError("kcal 同蛋白質要填正數。");
      return;
    }
    setPhaseError("");
    savePhase.mutate({
      key: phase.key,
      startDate: phaseDraft.startDate,
      endDate: phaseDraft.endDate || null,
      kcal,
      proteinG: phaseDraft.proteinOverride
        ? proteinG
        : proteinForWeight(targets.bodyWeightKg),
      proteinOverride: phaseDraft.proteinOverride,
    });
  };

  // Live suggestions: Bryan's recent/frequent foods first, then the
  // built-in database (brands + generic + Hong Kong/UK foods).
  const trimmedQuery = foodQuery.trim();
  const recentSuggestions = recentFoods
    .filter((recent) => recentMatchesQuery(recent.name, trimmedQuery))
    .slice(0, 6)
    .map(recentToFoodItem);
  const recentNames = new Set(recentSuggestions.map((food) => food.name.toLowerCase()));
  const databaseSuggestions = (
    trimmedQuery ? searchFoods(trimmedQuery) : popularFoods()
  ).filter((food) => !recentNames.has(food.name.toLowerCase()));

  const renderSuggestion = (food: FoodItem) => (
    <button
      key={`${food.name}-${food.servingLabel}`}
      type="button"
      aria-label={`揀 ${food.name} ${food.servingLabel}`}
      aria-pressed={selectedFood?.name === food.name}
      onClick={() => pickSuggestion(food)}
      className={`w-full shrink-0 rounded-lg border-2 px-2 py-1.5 text-left active:scale-[0.99] ${
        selectedFood?.name === food.name
          ? "border-[var(--accent)] bg-[var(--accent-soft)]"
          : "border-[var(--border)] bg-[var(--surface)]"
      }`}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 text-sm leading-tight font-extrabold break-words">
          {food.name}
        </span>
        <span className="shrink-0 text-sm font-black text-[var(--accent)]">
          {fmt(food.kcal)}
          <span className="ml-0.5 text-[11px] font-bold text-[var(--dim)]">kcal</span>
        </span>
      </span>
      <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] font-bold text-[var(--dim)]">
        <span>{food.servingLabel}</span>
        <span>
          蛋白 {fmt1(food.proteinG)}g · 碳水 {fmt1(food.carbsG)}g · 脂肪 {fmt1(food.fatG)}g
        </span>
        {food.timesLogged !== undefined && (
          <span className="rounded bg-[var(--accent)] px-1 py-px text-[10px] font-black text-[var(--on-accent)]">
            常用 ×{food.timesLogged}
          </span>
        )}
        {food.kind === "brand" && food.timesLogged === undefined && (
          <span className="rounded bg-[var(--surface-alt)] px-1 py-px text-[10px] font-black">
            品牌標籤
          </span>
        )}
        {food.kind === "estimate" && (
          <span className="rounded bg-[var(--trial-bg)] px-1 py-px text-[10px] font-black text-[var(--trial)]">
            估算
          </span>
        )}
      </span>
    </button>
  );

  const renderForm = (meal: Meal) => (
    <section
      ref={formRef}
      aria-label={editingId !== null ? "改食物記錄" : `搜尋或手動加食物去${mealLabel(meal)}`}
      className="mt-2 rounded-xl border-2 border-[var(--accent)] bg-[var(--bg)] p-2.5"
    >
      <h4 className="text-base font-black">
        {editingId !== null ? "改呢樣食物" : `加食物去${mealLabel(meal)}`}
        <span className="ml-1.5 text-xs font-bold text-[var(--dim)]">{dateLabel(date)}</span>
      </h4>
      <div className="mt-2">
        <span className={labelClass}>邊一餐</span>
        <div className="mt-1">
          <MealPicker value={formMeal} onChange={setFormMeal} ariaPrefix="放入" />
        </div>
      </div>

      {editingId === null && (
        <div className="mt-2.5">
          <label htmlFor="food-search" className={labelClass}>
            🔍 搜尋食物（打幾個字就有建議）
          </label>
          <input
            id="food-search"
            type="search"
            autoComplete="off"
            placeholder="打 hue、whey、雞胸、叉燒…"
            aria-label="搜尋食物"
            value={foodQuery}
            onChange={(event) => setFoodQuery(event.target.value)}
            className={`${inputClass} mt-0.5 border-[var(--accent)]`}
          />
          <div className="mt-1.5 flex max-h-72 flex-col gap-1 overflow-y-auto pr-0.5">
            {recentSuggestions.length > 0 && (
              <>
                <p className="text-[11px] font-black text-[var(--dim)]">最近／常用</p>
                {recentSuggestions.map(renderSuggestion)}
              </>
            )}
            {databaseSuggestions.length > 0 && (
              <>
                <p className="text-[11px] font-black text-[var(--dim)]">
                  {trimmedQuery ? "搜尋結果" : "熱門食物"}
                </p>
                {databaseSuggestions.map(renderSuggestion)}
              </>
            )}
            {trimmedQuery &&
              recentSuggestions.length === 0 &&
              databaseSuggestions.length === 0 && (
                <p className="py-1 text-sm font-bold text-[var(--dim)]">
                  搵唔到「{trimmedQuery}」，可以喺下面自己填，或者影相掃描。
                </p>
              )}
          </div>
          <p className="mt-1 text-[11px] font-bold text-[var(--dim)]">
            品牌數值跟包裝標籤（口味會有少少出入，以你手上包裝為準）；標住「估算」嘅係一般份量估計。揀完可以改份量同數字先加入。
          </p>

          {selectedFood && (
            <div className="mt-2 rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] p-2.5">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-sm font-black">{selectedFood.name}</p>
                <button
                  type="button"
                  aria-label="唔用呢個食物建議"
                  onClick={() => {
                    setSelectedFood(null);
                    setDraft(emptyDraft);
                    setServings("1");
                    setGramsInput("");
                  }}
                  className="h-8 shrink-0 rounded-md px-1.5 text-xs font-extrabold text-[var(--dim)] underline underline-offset-2 active:scale-95"
                >
                  唔用呢個
                </button>
              </div>
              <p className="mt-0.5 text-xs font-bold text-[var(--dim)]">
                每份 {selectedFood.servingLabel}：{fmt(selectedFood.kcal)} kcal · 蛋白質{" "}
                {fmt1(selectedFood.proteinG)}g · 碳水 {fmt1(selectedFood.carbsG)}g · 脂肪{" "}
                {fmt1(selectedFood.fatG)}g
                {selectedFood.kind === "estimate" ? "（估算）" : ""}
              </p>
              {selectedFood.ingredients && (
                <p className="mt-1 text-[11px] leading-snug font-bold text-[var(--dim)]">
                  成分：{selectedFood.ingredients}
                </p>
              )}
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div>
                  <span className={labelClass}>份數</span>
                  <div className="mt-0.5 flex items-stretch gap-1">
                    <button
                      type="button"
                      aria-label="減少份數"
                      onClick={() =>
                        changeServings(
                          String(
                            Math.max(
                              0.5,
                              (Number.parseFloat(servings) || 1) - 0.5,
                            ),
                          ),
                        )
                      }
                      className="h-11 w-10 shrink-0 rounded-lg bg-[var(--surface-alt)] text-lg font-black active:scale-95"
                    >
                      −
                    </button>
                    <input
                      aria-label="份數"
                      inputMode="decimal"
                      value={servings}
                      onChange={(event) => changeServings(event.target.value)}
                      className={`${inputClass} min-w-0 flex-1 px-1 text-center`}
                    />
                    <button
                      type="button"
                      aria-label="增加份數"
                      onClick={() =>
                        changeServings(
                          String((Number.parseFloat(servings) || 1) + 0.5),
                        )
                      }
                      className="h-11 w-10 shrink-0 rounded-lg bg-[var(--surface-alt)] text-lg font-black active:scale-95"
                    >
                      ＋
                    </button>
                  </div>
                </div>
                {selectedFood.servingGrams > 0 && (
                  <div>
                    <label htmlFor="food-grams" className={labelClass}>
                      或者入{selectedFood.unit === "ml" ? "毫升 ml" : "克數 g"}
                    </label>
                    <input
                      id="food-grams"
                      aria-label={`份量${selectedFood.unit}`}
                      inputMode="decimal"
                      value={gramsInput}
                      onChange={(event) => changeGrams(event.target.value)}
                      className={`${inputClass} mt-0.5 px-1 text-center`}
                    />
                  </div>
                )}
              </div>
              <p className="mt-1.5 text-sm font-black text-[var(--accent)]">
                合共 {draft.kcal || "0"} kcal · 蛋白質 {draft.proteinG || "0"}g · 碳水{" "}
                {draft.carbsG || "0"}g · 脂肪 {draft.fatG || "0"}g
              </p>
            </div>
          )}
          <p className="mt-2.5 text-[11px] font-black text-[var(--dim)]">
            {selectedFood ? "下面可以再改名、份量同數字：" : "或者自己填："}
          </p>
        </div>
      )}

      <div className="mt-2 flex flex-col gap-2">
        <div>
          <label htmlFor="food-name" className={labelClass}>
            食物名
          </label>
          <input
            {...FIELDS.updateNutritionEntry.entry.name}
            id="food-name"
            placeholder="例如：雞胸飯"
            value={draft.name}
            onChange={(event) => {
              if (selectedFood && event.target.value !== selectedFood.name) {
                setSelectedFood(null);
              }
              setDraft((d) => ({ ...d, name: event.target.value }));
            }}
            className={`${inputClass} mt-0.5`}
          />
        </div>
        <div>
          <label htmlFor="food-amount" className={labelClass}>
            份量（克數或者 serving）
          </label>
          <input
            {...FIELDS.updateNutritionEntry.entry.amountLabel}
            id="food-amount"
            placeholder="例如：200g、1 碗、1 serving"
            value={draft.amountLabel}
            onChange={(event) => setDraft((d) => ({ ...d, amountLabel: event.target.value }))}
            className={`${inputClass} mt-0.5`}
          />
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { key: "kcal", label: "kcal", field: FIELDS.updateNutritionEntry.entry.kcal },
              {
                key: "proteinG",
                label: "蛋白質 g",
                field: FIELDS.updateNutritionEntry.entry.proteinG,
              },
              {
                key: "carbsG",
                label: "碳水 g",
                field: FIELDS.updateNutritionEntry.entry.carbsG,
              },
              { key: "fatG", label: "脂肪 g", field: FIELDS.updateNutritionEntry.entry.fatG },
            ] as const
          ).map((field) => (
            <div key={field.key}>
              <label htmlFor={`food-${field.key}`} className={labelClass}>
                {field.label}
              </label>
              <input
                {...field.field}
                id={`food-${field.key}`}
                inputMode="decimal"
                placeholder="0"
                value={draft[field.key]}
                onChange={(event) =>
                  setDraft((d) => ({ ...d, [field.key]: event.target.value }))
                }
                className={`${inputClass} mt-0.5 px-1 text-center`}
              />
            </div>
          ))}
        </div>
      </div>
      {formError && (
        <p role="alert" className="mt-2 text-sm font-bold text-[var(--danger)]">
          {formError}
        </p>
      )}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setShowForm(false);
            setEditingId(null);
            setDraft(emptyDraft);
            resetFoodSearch();
          }}
          className="h-11 rounded-xl border-2 border-[var(--border)] text-base font-extrabold"
        >
          取消
        </button>
        <button
          type="button"
          disabled={addEntries.isPending || updateEntry.isPending}
          onClick={submitForm}
          className="h-11 rounded-xl bg-[var(--accent)] text-base font-black text-[var(--on-accent)] disabled:opacity-60"
        >
          {editingId !== null ? "儲存修改" : `加入${mealLabel(formMeal)}`}
        </button>
      </div>
    </section>
  );

  const renderScanNoteBox = (idPrefix: string) => (
    <div>
      <label htmlFor={`${idPrefix}-scan-note`} className={labelClass}>
        📝 備註俾 AI（可選）：你實際食咗幾多？
      </label>
      <div className="mt-1 flex flex-wrap gap-1.5" role="group" aria-label="掃描備註快捷選項">
        {SCAN_CHIPS.map((chip) => {
          const active = scanChips.includes(chip.label);
          return (
            <button
              key={chip.label}
              type="button"
              aria-pressed={active}
              aria-label={`掃描備註：${chip.label}`}
              onClick={() =>
                setScanChips((chips) =>
                  active
                    ? chips.filter((label) => label !== chip.label)
                    : [...chips, chip.label],
                )
              }
              className={`h-9 rounded-full border-2 px-2.5 text-xs font-black active:scale-95 ${
                active
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border-[var(--border)] bg-[var(--surface-alt)] text-[var(--text)]"
              }`}
            >
              {active ? "✓ " : ""}
              {chip.label}
            </button>
          );
        })}
      </div>
      <textarea
        id={`${idPrefix}-scan-note`}
        aria-label="掃描備註"
        rows={2}
        maxLength={500}
        placeholder="例如：成枱食物我只食咗 3 隻雞翼，而且去咗皮"
        value={scanNoteInput}
        onChange={(event) => setScanNoteInput(event.target.value)}
        className="mt-1.5 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-base font-bold text-[var(--text)]"
      />
    </div>
  );

  const renderScanPanel = (meal: Meal) => (
    <section
      aria-label={`影${mealLabel(meal)}食物相掃描`}
      className="mt-2 rounded-xl border-2 border-[var(--trial)] bg-[var(--bg)] p-2.5"
    >
      <h4 className="text-base font-black">📷 影相掃描{mealLabel(meal)}</h4>
      <p className="mt-0.5 text-xs font-bold text-[var(--dim)]">
        影之前可以先寫低你實際食咗幾多，AI 會跟住備註計（例如只食咗一部分、去咗皮）。掃描後都仲可以改備註再重新分析。
      </p>
      <div className="mt-2">{renderScanNoteBox(`pre-${meal}`)}</div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => setShowScanPanelFor(null)}
          className="h-11 rounded-xl border-2 border-[var(--border)] text-sm font-extrabold active:scale-95"
        >
          取消
        </button>
        <button
          type="button"
          aria-label={`用相機影${mealLabel(meal)}食物相`}
          disabled={scan.isPending}
          onClick={() => {
            setScanMeal(meal);
            cameraInputRef.current?.click();
          }}
          className="h-11 rounded-xl bg-[var(--accent)] text-sm font-black text-[var(--on-accent)] active:scale-95 disabled:opacity-60"
        >
          📷 影相
        </button>
        <button
          type="button"
          aria-label={`上載${mealLabel(meal)}食物相掃描`}
          disabled={scan.isPending}
          onClick={() => {
            setScanMeal(meal);
            uploadInputRef.current?.click();
          }}
          className="h-11 rounded-xl border-2 border-[var(--accent)] text-sm font-black text-[var(--accent)] active:scale-95 disabled:opacity-60"
        >
          上載相片
        </button>
      </div>
    </section>
  );

  const renderScan = (meal: Meal) => (
    <section
      ref={scanRef}
      aria-label={`${mealLabel(meal)}相片掃描結果`}
      className="mt-2 rounded-xl border-2 border-[var(--trial)] bg-[var(--bg)] p-2.5"
    >
      {scanPreview && (
        <img
          src={scanPreview}
          alt="你影嘅食物相"
          className="max-h-40 w-full rounded-xl object-cover"
        />
      )}
      {scan.isPending ? (
        <p className="py-3 text-center text-base font-bold">認緊食物同估份量…</p>
      ) : scanItems && scanItems.length > 0 ? (
        <>
          <h4 className="mt-2 text-base font-black">估算結果（未記錄）</h4>
          <p className="mt-0.5 text-sm font-bold text-[var(--trial)]">
            呢個係估算，唔會自動入帳。改啱份量同數字，先撳「確認加入」。
          </p>
          {scanNote && <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">{scanNote}</p>}
          {scanAppliedNote && (
            <p className="mt-1 rounded-lg bg-[var(--accent-soft)] px-2 py-1.5 text-sm font-bold text-[var(--accent)]">
              ✏️ 跟你備註改咗：{scanAppliedNote}
            </p>
          )}
          <div className="mt-2 rounded-xl bg-[var(--surface)] p-2">
            {renderScanNoteBox(`post-${meal}`)}
            <button
              type="button"
              aria-label="跟備註重新分析呢張相"
              disabled={scan.isPending || !lastScanPhoto || !composedScanNote()}
              onClick={rescanWithNote}
              className="mt-1.5 h-10 w-full rounded-lg border-2 border-[var(--trial)] text-sm font-black text-[var(--trial)] active:scale-95 disabled:opacity-50"
            >
              {scan.isPending ? "重新分析緊…" : "跟備註重新分析"}
            </button>
            {!composedScanNote() && (
              <p className="mt-1 text-[11px] font-bold text-[var(--dim)]">
                揀快捷選項或者打備註，先可以重新分析。
              </p>
            )}
          </div>
          <div className="mt-2">
            <span className={labelClass}>邊一餐</span>
            <div className="mt-1">
              <MealPicker value={scanMeal} onChange={setScanMeal} ariaPrefix="掃描結果放入" />
            </div>
          </div>
          <div className="mt-2 flex flex-col gap-2">
            {scanItems.map((item, index) => (
              <div key={index} className="rounded-xl bg-[var(--surface)] p-2">
                <div className="flex gap-1.5">
                  <input
                    aria-label={`第 ${index + 1} 樣食物名`}
                    value={item.name}
                    maxLength={120}
                    onChange={(event) => updateScanItem(index, { name: event.target.value })}
                    className={`${inputClass} flex-1`}
                  />
                  <button
                    type="button"
                    aria-label={`移除 ${item.name}`}
                    onClick={() =>
                      setScanItems((items) =>
                        items ? items.filter((_, i) => i !== index) : items,
                      )
                    }
                    className="h-11 w-11 shrink-0 rounded-xl bg-[var(--surface-alt)] text-lg font-black text-[var(--danger)]"
                  >
                    ✕
                  </button>
                </div>
                <div className="mt-1.5 grid grid-cols-5 gap-1">
                  {(
                    [
                      { key: "portionGrams", label: "份量 g" },
                      { key: "kcal", label: "kcal" },
                      { key: "proteinG", label: "蛋白 g" },
                      { key: "carbsG", label: "碳水 g" },
                      { key: "fatG", label: "脂肪 g" },
                    ] as const
                  ).map((field) => (
                    <div key={field.key}>
                      <label
                        htmlFor={`scan-${index}-${field.key}`}
                        className="block text-center text-[11px] font-extrabold text-[var(--dim)]"
                      >
                        {field.label}
                      </label>
                      <input
                        id={`scan-${index}-${field.key}`}
                        aria-label={`${item.name} ${field.label}`}
                        inputMode="decimal"
                        value={String(item[field.key])}
                        onChange={(event) => {
                          const value = Number.parseFloat(event.target.value);
                          updateScanItem(index, {
                            [field.key]: Number.isNaN(value) ? 0 : value,
                          });
                        }}
                        className="mt-0.5 h-10 w-full rounded-lg border-2 border-[var(--border)] bg-[var(--bg)] px-0.5 text-center text-sm font-black text-[var(--text)]"
                      />
                    </div>
                  ))}
                </div>
                <p className="mt-1 text-[11px] font-bold text-[var(--dim)]">
                  改份量 g，kcal 同營養會自動跟住比例調整。
                </p>
              </div>
            ))}
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setScanItems(null);
                setScanPreview(null);
                setScanNote("");
                resetScanNote();
              }}
              className="h-11 rounded-xl border-2 border-[var(--border)] text-base font-extrabold"
            >
              唔要，取消
            </button>
            <button
              type="button"
              disabled={addEntries.isPending}
              onClick={confirmScan}
              className="h-11 rounded-xl bg-[var(--accent)] text-base font-black text-[var(--on-accent)] disabled:opacity-60"
            >
              確認加入{mealLabel(scanMeal)}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );

  const draftWeight = Number.parseFloat(targetDraft.bodyWeightKg);
  const draftProteinAuto = Number.isNaN(draftWeight) ? null : proteinForWeight(draftWeight);

  return (
    <div>
      {notice && (
        <p
          role="status"
          className="mb-2 rounded-xl border-2 border-[var(--danger)] px-3 py-2 text-sm font-bold text-[var(--danger)]"
        >
          {notice}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="睇前一日飲食"
          onClick={() => setDate(dateKey(addDays(parseKey(date), -1)))}
          className="h-11 w-11 shrink-0 rounded-xl bg-[var(--surface-alt)] text-xl font-black active:scale-95"
        >
          ‹
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-xl leading-tight font-black tracking-tight">
            {isToday ? "今日" : ""} {dateLabel(date)}
            {!isToday && (
              <button
                type="button"
                onClick={() => setDate(todayKey)}
                className="ml-2 align-middle text-sm font-extrabold text-[var(--accent)] underline underline-offset-4"
              >
                返去今日
              </button>
            )}
          </p>
        </div>
        <button
          type="button"
          aria-label="睇後一日飲食"
          onClick={() => setDate(dateKey(addDays(parseKey(date), 1)))}
          className="h-11 w-11 shrink-0 rounded-xl bg-[var(--surface-alt)] text-xl font-black active:scale-95"
        >
          ›
        </button>
      </div>

      <section
        aria-label="今日營養總數"
        className="mt-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[0_10px_24px_rgba(0,0,0,0.45)]"
      >
        <div className="flex items-end justify-between gap-2">
          <p className="text-3xl leading-none font-black">
            {fmt(totals.kcal)}
            <span className="ml-1 text-sm font-extrabold text-[var(--dim)]">
              / {fmt(targets.kcal)} kcal
            </span>
          </p>
          <p
            className={`text-base font-black ${kcalLeft >= 0 ? "text-[var(--accent)]" : "text-[var(--danger)]"}`}
          >
            {kcalLeft >= 0 ? `仲可以食 ${fmt(kcalLeft)}` : `超咗 ${fmt(-kcalLeft)}`}
          </p>
        </div>
        <div
          className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-alt)]"
          role="progressbar"
          aria-label="熱量進度"
          aria-valuenow={Math.round(totals.kcal)}
          aria-valuemin={0}
          aria-valuemax={Math.round(targets.kcal)}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${
              kcalLeft >= 0 ? "bg-[var(--accent)]" : "bg-[var(--danger)]"
            }`}
            style={{
              width: `${Math.min(100, targets.kcal === 0 ? 0 : (totals.kcal / targets.kcal) * 100)}%`,
            }}
          />
        </div>

        <div className="mt-2.5 flex items-end justify-between gap-2">
          <p className="text-lg leading-none font-black">
            蛋白質 {fmt1(totals.proteinG)}g
            <span className="ml-1 text-sm font-extrabold text-[var(--dim)]">
              / {fmt(targets.proteinG)}g
            </span>
          </p>
          <p
            className={`text-sm font-black ${proteinLeft > 0 ? "text-[var(--trial)]" : "text-[var(--accent)]"}`}
          >
            {proteinLeft > 0 ? `仲差 ${fmt1(proteinLeft)}g` : "夠蛋白質 ✓"}
          </p>
        </div>
        <div
          className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]"
          role="progressbar"
          aria-label="蛋白質進度"
          aria-valuenow={Math.round(totals.proteinG)}
          aria-valuemin={0}
          aria-valuemax={Math.round(targets.proteinG)}
        >
          <div
            className="h-full rounded-full bg-[var(--trial)] transition-[width] duration-500"
            style={{
              width: `${Math.min(100, targets.proteinG === 0 ? 0 : (totals.proteinG / targets.proteinG) * 100)}%`,
            }}
          />
        </div>
        <p className="mt-1 text-xs font-bold text-[var(--dim)]">
          {targets.proteinOverride
            ? `蛋白質目標：手動設定 ${fmt(targets.proteinG)}g（體重 ${fmt1(targets.bodyWeightKg)} kg × 2.0 = ${proteinForWeight(targets.bodyWeightKg)}g）`
            : `蛋白質目標：${fmt1(targets.bodyWeightKg)} kg × 2.0 = ${fmt(targets.proteinG)}g`}
        </p>

        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-[var(--dim)]">
            碳水 <span className="font-black text-[var(--text)]">{fmt1(totals.carbsG)}g</span>
            {" · "}脂肪{" "}
            <span className="font-black text-[var(--text)]">{fmt1(totals.fatG)}g</span>
          </p>
          <button
            type="button"
            aria-expanded={showTargets}
            onClick={() => {
              setTargetDraft({
                kcal: String(targets.kcal),
                bodyWeightKg: String(targets.bodyWeightKg),
                proteinG: String(targets.proteinG),
                proteinOverride: targets.proteinOverride,
              });
              setShowTargets((open) => !open);
            }}
            className="h-9 shrink-0 rounded-lg border-2 border-[var(--border)] px-2.5 text-xs font-extrabold active:scale-95"
          >
            改目標／體重
          </button>
        </div>

        {showTargets && (
          <div className="mt-2 rounded-xl bg-[var(--bg)] p-2.5">
            {targets.phaseName && (
              <p className="mb-2 text-xs font-bold text-[var(--dim)]">
                而家改緊{targets.phaseName}階段嘅目標；去到下一個階段，目標會按日期自動轉，唔使撳任何掣。
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="target-weight" className={labelClass}>
                  而家體重（kg）
                </label>
                <input
                  {...FIELDS.setNutritionTargets.bodyWeightKg}
                  id="target-weight"
                  inputMode="decimal"
                  value={targetDraft.bodyWeightKg}
                  onChange={(event) =>
                    setTargetDraft((d) => ({ ...d, bodyWeightKg: event.target.value }))
                  }
                  className={`${inputClass} mt-0.5 bg-[var(--surface)]`}
                />
              </div>
              <div>
                <label htmlFor="target-kcal" className={labelClass}>
                  每日 kcal 目標
                </label>
                <input
                  {...FIELDS.setNutritionTargets.kcal}
                  id="target-kcal"
                  inputMode="numeric"
                  value={targetDraft.kcal}
                  onChange={(event) =>
                    setTargetDraft((d) => ({ ...d, kcal: event.target.value }))
                  }
                  className={`${inputClass} mt-0.5 bg-[var(--surface)]`}
                />
              </div>
            </div>
            <div className="mt-2">
              <span className={labelClass}>蛋白質目標點計</span>
              <div className="mt-1">
                <ProteinModePicker
                  override={targetDraft.proteinOverride}
                  onChange={(proteinOverride) =>
                    setTargetDraft((d) => ({ ...d, proteinOverride }))
                  }
                  ariaPrefix="每日"
                />
              </div>
            </div>
            {targetDraft.proteinOverride ? (
              <div className="mt-2">
                <label htmlFor="target-protein" className={labelClass}>
                  每日蛋白質目標（g，手動）
                </label>
                <input
                  {...FIELDS.setNutritionTargets.proteinG}
                  id="target-protein"
                  inputMode="numeric"
                  value={targetDraft.proteinG}
                  onChange={(event) =>
                    setTargetDraft((d) => ({ ...d, proteinG: event.target.value }))
                  }
                  className={`${inputClass} mt-0.5 bg-[var(--surface)]`}
                />
              </div>
            ) : (
              <p className="mt-2 text-sm font-bold text-[var(--dim)]">
                {draftProteinAuto !== null
                  ? `蛋白質目標：${fmt1(draftWeight)} kg × 2.0 = ${draftProteinAuto}g，改體重會自動更新。`
                  : "填體重之後，蛋白質目標會用體重 × 2.0 自動計。"}
              </p>
            )}
            <button
              type="button"
              disabled={saveTargets.isPending}
              onClick={() => {
                const kcal = Number.parseFloat(targetDraft.kcal);
                const bodyWeightKg = Number.parseFloat(targetDraft.bodyWeightKg);
                const proteinG = Number.parseFloat(targetDraft.proteinG);
                if (
                  Number.isNaN(kcal) ||
                  kcal <= 0 ||
                  Number.isNaN(bodyWeightKg) ||
                  bodyWeightKg <= 0 ||
                  (targetDraft.proteinOverride && (Number.isNaN(proteinG) || proteinG <= 0))
                ) {
                  setNotice("目標同體重要填正數，例如 2000 kcal、60.5 kg。");
                  return;
                }
                saveTargets.mutate({
                  kcal,
                  bodyWeightKg,
                  proteinG: targetDraft.proteinOverride
                    ? proteinG
                    : proteinForWeight(bodyWeightKg),
                  proteinOverride: targetDraft.proteinOverride,
                });
              }}
              className="mt-2.5 h-11 w-full rounded-xl bg-[var(--accent)] text-base font-black text-[var(--on-accent)] disabled:opacity-60"
            >
              儲存目標
            </button>
          </div>
        )}
      </section>

      {phases.length > 0 && (
        <PhaseTimeline
          phases={phases}
          targets={targets}
          todayKey={todayKey}
          editingPhaseKey={editingPhaseKey}
          phaseDraft={phaseDraft}
          phaseError={phaseError}
          saving={savePhase.isPending}
          onEdit={startEditPhase}
          onCancelEdit={() => setEditingPhaseKey(null)}
          onDraftChange={setPhaseDraft}
          onSubmit={submitPhase}
        />
      )}

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="用相機影食物相"
        className="hidden"
        onChange={(event) => {
          void onPickPhoto(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        aria-label="上載食物相"
        className="hidden"
        onChange={(event) => {
          void onPickPhoto(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {MEALS.map((meal) => {
        const mealEntries = entries.filter((entry) => entry.meal === meal.key);
        const subtotal = mealEntries.reduce(
          (sum, entry) => ({
            kcal: sum.kcal + entry.kcal,
            proteinG: sum.proteinG + entry.proteinG,
            carbsG: sum.carbsG + entry.carbsG,
            fatG: sum.fatG + entry.fatG,
          }),
          { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
        );
        return (
          <section
            key={meal.key}
            aria-label={`${dateLabel(date)} ${meal.label}`}
            className="mt-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-base font-black">{meal.label}</h3>
              <p className="text-base font-black text-[var(--accent)]">
                {fmt(subtotal.kcal)}
                <span className="ml-0.5 text-xs font-bold text-[var(--dim)]">kcal</span>
              </p>
            </div>
            <p className="text-xs font-bold text-[var(--dim)]">
              {mealEntries.length === 0
                ? "未有記錄"
                : `蛋白質 ${fmt1(subtotal.proteinG)}g · 碳水 ${fmt1(subtotal.carbsG)}g · 脂肪 ${fmt1(subtotal.fatG)}g`}
            </p>

            {mealEntries.length > 0 && (
              <div className="mt-1 divide-y divide-[var(--border)]">
                {mealEntries.map((entry) => (
                  <div key={entry.id} className="py-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm leading-tight font-extrabold">
                          {entry.name}
                          {entry.amountLabel && (
                            <span className="ml-1.5 text-xs font-bold text-[var(--dim)]">
                              {entry.amountLabel}
                            </span>
                          )}
                          {entry.source === "photo" && (
                            <span className="ml-1.5 rounded bg-[var(--trial-bg)] px-1 py-0.5 align-middle text-[10px] font-extrabold text-[var(--trial)]">
                              相片估算
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-[var(--dim)]">
                          蛋白質 {fmt1(entry.proteinG)}g · 碳水 {fmt1(entry.carbsG)}g · 脂肪{" "}
                          {fmt1(entry.fatG)}g
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-base leading-tight font-black">
                          {fmt(entry.kcal)}
                          <span className="ml-0.5 text-[11px] font-bold text-[var(--dim)]">
                            kcal
                          </span>
                        </p>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            aria-label={`改 ${entry.name}`}
                            onClick={() => {
                              setEditingId(entry.id);
                              setFormMeal(entry.meal);
                              setDraft(draftFromEntry(entry));
                              resetFoodSearch();
                              setFormError("");
                              setShowForm(true);
                            }}
                            className="h-8 rounded-md px-2 text-xs font-extrabold text-[var(--dim)] underline underline-offset-2 active:scale-95"
                          >
                            改
                          </button>
                          <button
                            type="button"
                            aria-label={`刪除 ${entry.name}`}
                            onClick={() => setConfirmDeleteId(entry.id)}
                            className="h-8 rounded-md px-2 text-xs font-extrabold text-[var(--danger)] underline underline-offset-2 active:scale-95"
                          >
                            刪除
                          </button>
                        </div>
                      </div>
                    </div>
                    {confirmDeleteId === entry.id && (
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-10 rounded-lg border-2 border-[var(--border)] text-sm font-extrabold"
                        >
                          唔刪
                        </button>
                        <button
                          type="button"
                          disabled={deleteEntry.isPending}
                          onClick={() => deleteEntry.mutate(entry.id)}
                          className="h-10 rounded-lg bg-[var(--danger)] text-sm font-extrabold text-white disabled:opacity-60"
                        >
                          確定刪除 {entry.name}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-expanded={showForm && editingId === null && formMeal === meal.key}
                aria-label={`搜尋或手動加食物去${meal.label}`}
                onClick={() => openAddForm(meal.key)}
                className="h-10 rounded-lg border-2 border-[var(--border)] text-sm font-black active:scale-95"
              >
                ＋ 加食物
              </button>
              <button
                type="button"
                aria-expanded={showScanPanelFor === meal.key}
                aria-label={`影相或上載相掃描${meal.label}食物營養`}
                disabled={scan.isPending}
                onClick={() => {
                  setScanMeal(meal.key);
                  setShowScanPanelFor((open) => (open === meal.key ? null : meal.key));
                }}
                className="h-10 rounded-lg bg-[var(--accent)] text-sm font-black text-[var(--on-accent)] active:scale-95 disabled:opacity-60"
              >
                {scan.isPending && scanMeal === meal.key
                  ? "掃描緊…"
                  : "📷 影相／上載掃描"}
              </button>
            </div>

            {showForm && formMeal === meal.key && renderForm(meal.key)}
            {showScanPanelFor === meal.key && renderScanPanel(meal.key)}
            {scanPreview && scanMeal === meal.key && renderScan(meal.key)}
          </section>
        );
      })}

      <NutritionHistory
        days={days}
        mode={historyMode}
        onMode={setHistoryMode}
        onPickDay={(key) => setDate(key)}
      />
    </div>
  );
}

type PhaseDraft = {
  startDate: string;
  endDate: string;
  kcal: string;
  proteinG: string;
  proteinOverride: boolean;
};

function phaseStatus(phase: Phase, todayKey: string): "current" | "upcoming" | "done" {
  if (todayKey < phase.startDate) return "upcoming";
  if (phase.endDate !== null && todayKey > phase.endDate) return "done";
  return "current";
}

function PhaseTimeline({
  phases,
  targets,
  todayKey,
  editingPhaseKey,
  phaseDraft,
  phaseError,
  saving,
  onEdit,
  onCancelEdit,
  onDraftChange,
  onSubmit,
}: {
  phases: Phase[];
  targets: Nutrition["targets"];
  todayKey: string;
  editingPhaseKey: Phase["key"] | null;
  phaseDraft: PhaseDraft;
  phaseError: string;
  saving: boolean;
  onEdit: (phase: Phase) => void;
  onCancelEdit: () => void;
  onDraftChange: (draft: PhaseDraft) => void;
  onSubmit: (phase: Phase) => void;
}) {
  const current = phases.find((phase) => phaseStatus(phase, todayKey) === "current");
  const next = phases.find((phase) => phaseStatus(phase, todayKey) === "upcoming");

  const segmentFlex = (phase: Phase): number => {
    if (phase.endDate) return Math.max(14, daysBetween(phase.startDate, phase.endDate) + 1);
    return 40;
  };
  const segmentFill = (phase: Phase): number => {
    const status = phaseStatus(phase, todayKey);
    if (status === "done") return 100;
    if (status === "upcoming" || phase.endDate === null) return status === "current" ? 100 : 0;
    const total = daysBetween(phase.startDate, phase.endDate) + 1;
    const elapsed = daysBetween(phase.startDate, todayKey) + 1;
    return Math.min(100, Math.max(0, (elapsed / total) * 100));
  };

  let statusLine = "";
  if (current && current.endDate) {
    const remaining = daysBetween(todayKey, current.endDate);
    statusLine = `而家係${current.name}，仲有 ${remaining} 日（到 ${shortDate(current.endDate)}）`;
    if (next) {
      statusLine += `；之後${next.name} ${shortDate(next.startDate)} 開始，到期自動轉 ${fmt(next.kcalTarget)} kcal`;
    }
  } else if (current) {
    const dayCount = daysBetween(current.startDate, todayKey) + 1;
    statusLine = `而家係${current.name}，第 ${dayCount} 日（${shortDate(current.startDate)} 開始）`;
  } else if (next) {
    statusLine = `下一階段${next.name} ${shortDate(next.startDate)} 開始，仲有 ${daysBetween(todayKey, next.startDate)} 日`;
  }

  return (
    <section
      aria-label="目標階段"
      className="mt-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-base font-black">目標階段</h3>
        {current && (
          <span className="rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-xs font-black text-[var(--on-accent)]">
            而家：{current.name}
          </span>
        )}
      </div>

      <div
        className="mt-2 flex gap-1"
        role="progressbar"
        aria-label={statusLine || "目標階段進度"}
        aria-valuenow={current ? Math.round(segmentFill(current)) : 0}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {phases.map((phase) => {
          const status = phaseStatus(phase, todayKey);
          return (
            <div
              key={phase.key}
              className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-alt)]"
              style={{ flex: `${segmentFlex(phase)} 1 0%` }}
            >
              <div
                className={`h-full rounded-full ${status === "current" ? "bg-[var(--accent)]" : "bg-[var(--dim)]"}`}
                style={{ width: `${segmentFill(phase)}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between gap-2 text-[11px] font-bold text-[var(--dim)]">
        {phases.map((phase) => (
          <span
            key={phase.key}
            className={phaseStatus(phase, todayKey) === "current" ? "text-[var(--accent)]" : ""}
          >
            {phase.name} {shortDate(phase.startDate)}
            {phase.endDate ? `–${shortDate(phase.endDate)}` : " 起"}
          </span>
        ))}
      </div>
      {statusLine && <p className="mt-1 text-sm font-bold">{statusLine}</p>}

      <div className="mt-1 divide-y divide-[var(--border)]">
        {phases.map((phase) => {
          const status = phaseStatus(phase, todayKey);
          const editing = editingPhaseKey === phase.key;
          return (
            <div key={phase.key} className="py-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-black">
                    {phase.name}
                    <span
                      className={`ml-1.5 rounded px-1 py-0.5 align-middle text-[10px] font-extrabold ${
                        status === "current"
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--surface-alt)] text-[var(--dim)]"
                      }`}
                    >
                      {status === "current" ? "而家" : status === "upcoming" ? "之後" : "已完成"}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-[var(--dim)]">
                    {shortDate(phase.startDate)}
                    {phase.endDate ? ` – ${shortDate(phase.endDate)}` : " 開始，未定結束"} ·{" "}
                    {fmt(phase.kcalTarget)} kcal · 蛋白質 {fmt(phase.proteinTargetG)}g
                    {phase.proteinOverride
                      ? "（手動）"
                      : `（${fmt1(targets.bodyWeightKg)} kg × 2.0）`}
                    {status === "current"
                      ? " · 每日目標自動用緊呢個"
                      : status === "upcoming"
                        ? " · 到期自動轉用"
                        : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    aria-expanded={editing}
                    aria-label={`編輯${phase.name}階段日期同目標`}
                    onClick={() => (editing ? onCancelEdit() : onEdit(phase))}
                    className="h-9 rounded-lg bg-[var(--surface-alt)] px-2.5 text-xs font-extrabold active:scale-95"
                  >
                    編輯
                  </button>
                </div>
              </div>

              {editing && (
                <div className="mt-2 rounded-xl bg-[var(--bg)] p-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor={`phase-${phase.key}-start`} className={labelClass}>
                        開始日期
                      </label>
                      <input
                        id={`phase-${phase.key}-start`}
                        type="date"
                        value={phaseDraft.startDate}
                        onChange={(event) =>
                          onDraftChange({ ...phaseDraft, startDate: event.target.value })
                        }
                        className={`${inputClass} mt-0.5 bg-[var(--surface)]`}
                      />
                    </div>
                    <div>
                      <label htmlFor={`phase-${phase.key}-end`} className={labelClass}>
                        結束日期（可留空）
                      </label>
                      <input
                        id={`phase-${phase.key}-end`}
                        type="date"
                        value={phaseDraft.endDate}
                        onChange={(event) =>
                          onDraftChange({ ...phaseDraft, endDate: event.target.value })
                        }
                        className={`${inputClass} mt-0.5 bg-[var(--surface)]`}
                      />
                    </div>
                    <div>
                      <label htmlFor={`phase-${phase.key}-kcal`} className={labelClass}>
                        每日 kcal 目標
                      </label>
                      <input
                        {...FIELDS.updateNutritionPhase.kcal}
                        id={`phase-${phase.key}-kcal`}
                        inputMode="numeric"
                        value={phaseDraft.kcal}
                        onChange={(event) =>
                          onDraftChange({ ...phaseDraft, kcal: event.target.value })
                        }
                        className={`${inputClass} mt-0.5 bg-[var(--surface)]`}
                      />
                    </div>
                    {phaseDraft.proteinOverride && (
                      <div>
                        <label htmlFor={`phase-${phase.key}-protein`} className={labelClass}>
                          蛋白質目標（g，手動）
                        </label>
                        <input
                          {...FIELDS.updateNutritionPhase.proteinG}
                          id={`phase-${phase.key}-protein`}
                          inputMode="numeric"
                          value={phaseDraft.proteinG}
                          onChange={(event) =>
                            onDraftChange({ ...phaseDraft, proteinG: event.target.value })
                          }
                          className={`${inputClass} mt-0.5 bg-[var(--surface)]`}
                        />
                      </div>
                    )}
                  </div>
                  <div className="mt-2">
                    <span className={labelClass}>呢個階段蛋白質點計</span>
                    <div className="mt-1">
                      <ProteinModePicker
                        override={phaseDraft.proteinOverride}
                        onChange={(proteinOverride) =>
                          onDraftChange({ ...phaseDraft, proteinOverride })
                        }
                        ariaPrefix={`${phase.name}階段`}
                      />
                    </div>
                    {!phaseDraft.proteinOverride && (
                      <p className="mt-1.5 text-xs font-bold text-[var(--dim)]">
                        蛋白質目標：{fmt1(targets.bodyWeightKg)} kg × 2.0 ={" "}
                        {proteinForWeight(targets.bodyWeightKg)}g，改體重會自動更新。
                      </p>
                    )}
                  </div>
                  {phaseError && (
                    <p role="alert" className="mt-2 text-sm font-bold text-[var(--danger)]">
                      {phaseError}
                    </p>
                  )}
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onCancelEdit}
                      className="h-11 rounded-xl border-2 border-[var(--border)] text-base font-extrabold"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onSubmit(phase)}
                      className="h-11 rounded-xl bg-[var(--accent)] text-base font-black text-[var(--on-accent)] disabled:opacity-60"
                    >
                      儲存{phase.name}階段
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function summarizeDays(days: DaySummary[]): {
  loggedDays: number;
  avgKcal: number;
  avgProteinG: number;
  avgCarbsG: number;
  avgFatG: number;
} {
  const loggedDays = days.length;
  const total = days.reduce(
    (sum, day) => ({
      kcal: sum.kcal + day.kcal,
      proteinG: sum.proteinG + day.proteinG,
      carbsG: sum.carbsG + day.carbsG,
      fatG: sum.fatG + day.fatG,
    }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );
  const divide = (value: number) => (loggedDays === 0 ? 0 : value / loggedDays);
  return {
    loggedDays,
    avgKcal: divide(total.kcal),
    avgProteinG: divide(total.proteinG),
    avgCarbsG: divide(total.carbsG),
    avgFatG: divide(total.fatG),
  };
}

function AverageStats({ days }: { days: DaySummary[] }) {
  const stats = summarizeDays(days);
  const items = [
    { label: "平均 kcal/日", value: fmt(stats.avgKcal) },
    { label: "平均蛋白質/日", value: `${fmt1(stats.avgProteinG)}g` },
    { label: "平均碳水/日", value: `${fmt1(stats.avgCarbsG)}g` },
    { label: "平均脂肪/日", value: `${fmt1(stats.avgFatG)}g` },
  ];
  return (
    <div>
      <div className="grid grid-cols-4 gap-1.5">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-[var(--surface-alt)] px-1 py-2 text-center"
          >
            <p className="truncate text-sm leading-tight font-black text-[var(--accent)] sm:text-base">
              {item.value}
            </p>
            <p className="mt-0.5 text-[11px] leading-tight font-bold text-[var(--dim)]">
              {item.label}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[11px] font-bold text-[var(--dim)]">
        平均只計有記錄嘅 {stats.loggedDays} 日。
      </p>
    </div>
  );
}

function NutritionHistory({
  days,
  mode,
  onMode,
  onPickDay,
}: {
  days: DaySummary[];
  mode: "day" | "week" | "month";
  onMode: (mode: "day" | "week" | "month") => void;
  onPickDay: (date: string) => void;
}) {
  const groups = new Map<string, DaySummary[]>();
  for (const day of days) {
    let key: string;
    if (mode === "day") {
      key = day.date;
    } else if (mode === "month") {
      key = day.date.slice(0, 7);
    } else {
      const date = parseKey(day.date);
      key = dateKey(addDays(date, -((date.getDay() + 6) % 7)));
    }
    const list = groups.get(key) ?? [];
    list.push(day);
    groups.set(key, list);
  }
  const sortedGroups = [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <section aria-label="飲食歷史" className="mt-4">
      <h3 className="text-lg font-black">飲食歷史</h3>
      <nav aria-label="飲食歷史睇法" className="mt-1.5 grid grid-cols-3 gap-1.5">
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
            aria-label={`用${tab.label}睇飲食歷史`}
            onClick={() => onMode(tab.key)}
            className={`h-10 rounded-xl border-2 text-base font-black active:scale-95 ${
              mode === tab.key
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {days.length === 0 ? (
        <p className="mt-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 text-center text-sm font-bold text-[var(--dim)]">
          未有飲食記錄，加咗食物之後，呢度會按日、週、月睇返平均。
        </p>
      ) : mode === "day" ? (
        <div className="mt-2 flex flex-col gap-1.5">
          {days.map((day) => (
            <button
              key={day.date}
              type="button"
              aria-label={`睇 ${dateLabel(day.date)} 飲食，${fmt(day.kcal)} kcal，蛋白質 ${fmt1(day.proteinG)}g`}
              onClick={() => onPickDay(day.date)}
              className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-2.5 text-left active:scale-[0.99]"
            >
              <span className="flex items-center justify-between gap-2 text-sm">
                <span className="font-black">{dateLabel(day.date)}</span>
                <span className="font-black text-[var(--accent)]">{fmt(day.kcal)} kcal</span>
              </span>
              <span className="mt-0.5 block text-xs font-bold text-[var(--dim)]">
                蛋白質 {fmt1(day.proteinG)}g · 碳水 {fmt1(day.carbsG)}g · 脂肪 {fmt1(day.fatG)}g
                · {day.entryCount} 樣食物
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-2 flex flex-col gap-2">
          {sortedGroups.map(([key, groupDays]) => {
            let title: string;
            if (mode === "month") {
              const [year = "", month = ""] = key.split("-");
              title = `${year}年${Number(month)}月`;
            } else {
              const monday = parseKey(key);
              const sunday = addDays(monday, 6);
              title = `${monday.getDate()}/${monday.getMonth() + 1} – ${sunday.getDate()}/${sunday.getMonth() + 1} 嗰週`;
            }
            return (
              <section
                key={key}
                aria-label={`${title}飲食總結`}
                className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-2.5"
              >
                <h4 className="text-base font-black">{title}</h4>
                <div className="mt-1.5">
                  <AverageStats days={groupDays} />
                </div>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
