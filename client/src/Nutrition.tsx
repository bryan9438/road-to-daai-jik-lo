import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Nutrition = ApiResponse<typeof api, "getNutrition">;
type Entry = Nutrition["entries"][number];
type DaySummary = Nutrition["days"][number];
type ScanItem = ApiResponse<typeof api, "scanFoodPhoto">["items"][number];

const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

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

function fmt(value: number): string {
  return `${Math.round(value).toLocaleString("en-GB")}`;
}

function fmt1(value: number): string {
  return `${Math.round(value * 10) / 10}`;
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

export function NutritionView() {
  const queryClient = useQueryClient();
  const todayKey = dateKey(new Date());
  const [date, setDate] = useState(todayKey);
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<DraftEntry>(emptyDraft);
  const [formError, setFormError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [showTargets, setShowTargets] = useState(false);
  const [targetDraft, setTargetDraft] = useState({ kcal: "", proteinG: "" });
  const [historyMode, setHistoryMode] = useState<"day" | "week" | "month">("day");
  const [scanPreview, setScanPreview] = useState<string | null>(null);
  const [scanItems, setScanItems] = useState<EditableScanItem[] | null>(null);
  const [scanNote, setScanNote] = useState("");
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const query = useQuery({
    queryKey: ["nutrition", date],
    queryFn: () => api.getNutrition({ date }),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["nutrition"] });
  const failed = () => setNotice("儲存唔到，檢查網絡再試一次。");

  const addEntries = useMutation({
    mutationFn: (entries: (ReturnType<typeof parseDraft> & { source: "manual" | "photo" })[]) =>
      api.addNutritionEntries({
        date,
        entries: entries.filter((entry) => entry !== null),
      }),
    onSuccess: () => {
      setNotice("");
      setShowForm(false);
      setDraft(emptyDraft);
      setScanItems(null);
      setScanPreview(null);
      setScanNote("");
    },
    onError: failed,
    onSettled: invalidate,
  });

  const updateEntry = useMutation({
    mutationFn: (vars: { id: number; entry: NonNullable<ReturnType<typeof parseDraft>> }) =>
      api.updateNutritionEntry({
        id: vars.id,
        entry: { ...vars.entry, source: "manual" },
      }),
    onSuccess: () => {
      setNotice("");
      setEditingId(null);
      setShowForm(false);
      setDraft(emptyDraft);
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
    mutationFn: (vars: { kcal: number; proteinG: number }) => api.setNutritionTargets(vars),
    onSuccess: () => {
      setNotice("");
      setShowTargets(false);
    },
    onError: failed,
    onSettled: invalidate,
  });

  const scan = useMutation({
    mutationFn: (vars: { dataBase64: string; mimeType: string }) => api.scanFoodPhoto(vars),
    onSuccess: (result) => {
      setNotice("");
      setScanNote(result.note);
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
    setScanPreview(URL.createObjectURL(file));
    try {
      scan.mutate(await photoToJpeg(file));
    } catch {
      setNotice("讀唔到呢張相，試下用 JPG 相，或者手動加。");
    }
  };

  if (query.isPending) {
    return <p className="py-10 text-center text-lg font-bold">載入緊飲食記錄…</p>;
  }
  if (query.isError || !query.data) {
    return (
      <div className="flex flex-col items-center gap-4 py-10">
        <p className="text-center text-lg font-bold">載入唔到飲食記錄，檢查網絡再試。</p>
        <button
          type="button"
          onClick={() => query.refetch()}
          className="h-14 rounded-2xl bg-[var(--accent)] px-8 text-lg font-extrabold text-[var(--on-accent)]"
        >
          再試一次
        </button>
      </div>
    );
  }

  const { entries, targets, days } = query.data;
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
      updateEntry.mutate({ id: editingId, entry: parsed });
    } else {
      addEntries.mutate([{ ...parsed, source: "manual" }]);
    }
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
      })),
    );
  };

  const inputClass =
    "h-14 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] px-3 text-lg font-bold text-[var(--text)]";
  const labelClass = "block text-sm font-extrabold text-[var(--dim)]";

  return (
    <div>
      {notice && (
        <p
          role="status"
          className="mb-3 rounded-2xl border-2 border-[var(--danger)] px-4 py-3 font-bold text-[var(--danger)]"
        >
          {notice}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="睇前一日飲食"
          onClick={() => setDate(dateKey(addDays(parseKey(date), -1)))}
          className="h-14 w-14 shrink-0 rounded-2xl bg-[var(--surface-alt)] text-2xl font-black active:scale-95"
        >
          ‹
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-2xl font-black tracking-tight">
            {isToday ? "今日" : ""} {dateLabel(date)}
          </p>
          {!isToday && (
            <button
              type="button"
              onClick={() => setDate(todayKey)}
              className="font-extrabold text-[var(--accent)] underline underline-offset-4"
            >
              返去今日
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label="睇後一日飲食"
          onClick={() => setDate(dateKey(addDays(parseKey(date), 1)))}
          className="h-14 w-14 shrink-0 rounded-2xl bg-[var(--surface-alt)] text-2xl font-black active:scale-95"
        >
          ›
        </button>
      </div>

      <section
        aria-label="今日營養總數"
        className="mt-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_14px_34px_rgba(0,0,0,0.45)]"
      >
        <div className="flex items-end justify-between gap-2">
          <p className="text-4xl leading-none font-black">
            {fmt(totals.kcal)}
            <span className="ml-1 text-lg font-extrabold text-[var(--dim)]">
              / {fmt(targets.kcal)} kcal
            </span>
          </p>
          <p
            className={`text-lg font-black ${kcalLeft >= 0 ? "text-[var(--accent)]" : "text-[var(--danger)]"}`}
          >
            {kcalLeft >= 0 ? `仲可以食 ${fmt(kcalLeft)}` : `超咗 ${fmt(-kcalLeft)}`}
          </p>
        </div>
        <div
          className="mt-2.5 h-3.5 overflow-hidden rounded-full bg-[var(--surface-alt)]"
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

        <div className="mt-4 flex items-end justify-between gap-2">
          <p className="text-2xl leading-none font-black">
            蛋白質 {fmt1(totals.proteinG)}g
            <span className="ml-1 text-base font-extrabold text-[var(--dim)]">
              / {fmt(targets.proteinG)}g
            </span>
          </p>
          <p
            className={`font-black ${proteinLeft > 0 ? "text-[var(--trial)]" : "text-[var(--accent)]"}`}
          >
            {proteinLeft > 0 ? `仲差 ${fmt1(proteinLeft)}g` : "夠蛋白質 ✓"}
          </p>
        </div>
        <div
          className="mt-2 h-3 overflow-hidden rounded-full bg-[var(--surface-alt)]"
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

        <div className="mt-4 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-[var(--surface-alt)] px-2 py-2.5">
            <p className="text-xl font-black">{fmt1(totals.carbsG)}g</p>
            <p className="text-xs font-bold text-[var(--dim)]">碳水化合物</p>
          </div>
          <div className="rounded-2xl bg-[var(--surface-alt)] px-2 py-2.5">
            <p className="text-xl font-black">{fmt1(totals.fatG)}g</p>
            <p className="text-xs font-bold text-[var(--dim)]">脂肪</p>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={showTargets}
          onClick={() => {
            setTargetDraft({ kcal: String(targets.kcal), proteinG: String(targets.proteinG) });
            setShowTargets((open) => !open);
          }}
          className="mt-3 h-12 w-full rounded-2xl border-2 border-[var(--border)] font-extrabold active:scale-[0.98]"
        >
          改每日目標（而家 {fmt(targets.kcal)} kcal · 蛋白質 {fmt(targets.proteinG)}g）
        </button>
        {showTargets && (
          <div className="mt-3 rounded-2xl bg-[var(--bg)] p-3">
            <div className="grid grid-cols-2 gap-2">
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
                  className={`${inputClass} mt-1`}
                />
              </div>
              <div>
                <label htmlFor="target-protein" className={labelClass}>
                  每日蛋白質目標（g）
                </label>
                <input
                  {...FIELDS.setNutritionTargets.proteinG}
                  id="target-protein"
                  inputMode="numeric"
                  value={targetDraft.proteinG}
                  onChange={(event) =>
                    setTargetDraft((d) => ({ ...d, proteinG: event.target.value }))
                  }
                  className={`${inputClass} mt-1`}
                />
              </div>
            </div>
            <p className="mt-2 text-sm font-bold text-[var(--dim)]">
              之後增肌嗰陣，可以喺呢度調高目標。
            </p>
            <button
              type="button"
              disabled={saveTargets.isPending}
              onClick={() => {
                const kcal = Number.parseFloat(targetDraft.kcal);
                const proteinG = Number.parseFloat(targetDraft.proteinG);
                if (Number.isNaN(kcal) || Number.isNaN(proteinG) || kcal <= 0 || proteinG <= 0) {
                  setNotice("目標要填正數，例如 2000 kcal、110g 蛋白質。");
                  return;
                }
                saveTargets.mutate({ kcal, proteinG });
              }}
              className="mt-3 h-14 w-full rounded-2xl bg-[var(--accent)] text-lg font-black text-[var(--on-accent)] disabled:opacity-60"
            >
              儲存目標
            </button>
          </div>
        )}
      </section>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-label="用相機影食物相掃描營養"
          disabled={scan.isPending}
          onClick={() => cameraInputRef.current?.click()}
          className="h-16 rounded-2xl bg-[var(--accent)] text-lg font-black text-[var(--on-accent)] shadow-[0_10px_30px_rgba(184,245,61,0.3)] active:scale-[0.98] disabled:opacity-60"
        >
          {scan.isPending ? "掃描緊…" : "📷 影相"}
        </button>
        <button
          type="button"
          aria-label="上載食物相掃描營養"
          disabled={scan.isPending}
          onClick={() => uploadInputRef.current?.click()}
          className="h-16 rounded-2xl border-2 border-[var(--accent)] text-lg font-black text-[var(--accent)] active:scale-[0.98] disabled:opacity-60"
        >
          上載相片
        </button>
        <button
          type="button"
          aria-expanded={showForm && editingId === null}
          onClick={() => {
            setEditingId(null);
            setDraft(emptyDraft);
            setFormError("");
            setShowForm((open) => !open);
          }}
          className="col-span-2 h-14 rounded-2xl border-2 border-[var(--border)] text-lg font-black active:scale-[0.98]"
        >
          ＋ 手動加食物
        </button>
      </div>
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

      {scanPreview && (
        <section
          aria-label="相片掃描結果"
          className="mt-3 rounded-[var(--radius)] border-2 border-[var(--trial)] bg-[var(--surface)] p-4"
        >
          <img
            src={scanPreview}
            alt="你影嘅食物相"
            className="max-h-56 w-full rounded-2xl object-cover"
          />
          {scan.isPending ? (
            <p className="py-4 text-center text-lg font-bold">認緊食物同估份量…</p>
          ) : scanItems && scanItems.length > 0 ? (
            <>
              <h3 className="mt-3 text-xl font-black">估算結果（未記錄）</h3>
              <p className="mt-1 font-bold text-[var(--trial)]">
                呢個係估算，唔會自動入帳。改啱份量同數字，先撳「確認加入」。
              </p>
              {scanNote && <p className="mt-1 font-bold text-[var(--dim)]">{scanNote}</p>}
              <div className="mt-3 flex flex-col gap-3">
                {scanItems.map((item, index) => (
                  <div key={index} className="rounded-2xl bg-[var(--bg)] p-3">
                    <div className="flex gap-2">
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
                        className="h-14 w-14 shrink-0 rounded-2xl bg-[var(--surface-alt)] text-xl font-black text-[var(--danger)]"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-5 gap-1.5">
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
                            className="block text-center text-xs font-extrabold text-[var(--dim)]"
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
                            className="mt-1 h-12 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-1 text-center font-black text-[var(--text)]"
                          />
                        </div>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs font-bold text-[var(--dim)]">
                      改份量 g，kcal 同營養會自動跟住比例調整。
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setScanItems(null);
                    setScanPreview(null);
                    setScanNote("");
                  }}
                  className="h-14 rounded-2xl border-2 border-[var(--border)] text-lg font-extrabold"
                >
                  唔要，取消
                </button>
                <button
                  type="button"
                  disabled={addEntries.isPending}
                  onClick={confirmScan}
                  className="h-14 rounded-2xl bg-[var(--accent)] text-lg font-black text-[var(--on-accent)] disabled:opacity-60"
                >
                  確認加入 {dateLabel(date)}
                </button>
              </div>
            </>
          ) : null}
        </section>
      )}

      {showForm && (
        <section
          aria-label={editingId !== null ? "改食物記錄" : "手動加食物"}
          className="mt-3 rounded-[var(--radius)] border-2 border-[var(--accent)] bg-[var(--surface)] p-4"
        >
          <h3 className="text-xl font-black">
            {editingId !== null ? "改呢樣食物" : `加食物去 ${dateLabel(date)}`}
          </h3>
          <div className="mt-3 flex flex-col gap-3">
            <div>
              <label htmlFor="food-name" className={labelClass}>
                食物名
              </label>
              <input
                {...FIELDS.updateNutritionEntry.entry.name}
                id="food-name"
                placeholder="例如：雞胸飯"
                value={draft.name}
                onChange={(event) => setDraft((d) => ({ ...d, name: event.target.value }))}
                className={`${inputClass} mt-1`}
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
                onChange={(event) =>
                  setDraft((d) => ({ ...d, amountLabel: event.target.value }))
                }
                className={`${inputClass} mt-1`}
              />
            </div>
            <div className="grid grid-cols-4 gap-2">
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
                    className={`${inputClass} mt-1 px-2 text-center`}
                  />
                </div>
              ))}
            </div>
          </div>
          {formError && (
            <p role="alert" className="mt-3 font-bold text-[var(--danger)]">
              {formError}
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
                setDraft(emptyDraft);
              }}
              className="h-14 rounded-2xl border-2 border-[var(--border)] text-lg font-extrabold"
            >
              取消
            </button>
            <button
              type="button"
              disabled={addEntries.isPending || updateEntry.isPending}
              onClick={submitForm}
              className="h-14 rounded-2xl bg-[var(--accent)] text-lg font-black text-[var(--on-accent)] disabled:opacity-60"
            >
              {editingId !== null ? "儲存修改" : "加入記錄"}
            </button>
          </div>
        </section>
      )}

      <section aria-label={`${dateLabel(date)} 食咗咩`} className="mt-4">
        <h3 className="text-xl font-black">
          {dateLabel(date)} 食咗咩
          <span className="ml-2 text-base font-bold text-[var(--dim)]">
            {entries.length} 樣
          </span>
        </h3>
        {entries.length === 0 ? (
          <p className="mt-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 text-center font-bold text-[var(--dim)]">
            呢日未有記錄。影相掃描，或者手動加第一樣食物。
          </p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-lg leading-tight font-black">
                      {entry.name}
                      {entry.amountLabel && (
                        <span className="ml-2 text-sm font-bold text-[var(--dim)]">
                          {entry.amountLabel}
                        </span>
                      )}
                      {entry.source === "photo" && (
                        <span className="ml-2 rounded-md bg-[var(--trial-bg)] px-1.5 py-0.5 align-middle text-xs font-extrabold text-[var(--trial)]">
                          相片估算
                        </span>
                      )}
                    </p>
                    <p className="mt-1 font-bold text-[var(--dim)]">
                      蛋白質 {fmt1(entry.proteinG)}g · 碳水 {fmt1(entry.carbsG)}g · 脂肪{" "}
                      {fmt1(entry.fatG)}g
                    </p>
                  </div>
                  <p className="shrink-0 text-xl font-black text-[var(--accent)]">
                    {fmt(entry.kcal)}
                    <span className="ml-0.5 text-sm font-bold text-[var(--dim)]">kcal</span>
                  </p>
                </div>
                {confirmDeleteId === entry.id ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-12 rounded-2xl border-2 border-[var(--border)] font-extrabold"
                    >
                      唔刪
                    </button>
                    <button
                      type="button"
                      disabled={deleteEntry.isPending}
                      onClick={() => deleteEntry.mutate(entry.id)}
                      className="h-12 rounded-2xl bg-[var(--danger)] font-extrabold text-white disabled:opacity-60"
                    >
                      確定刪除 {entry.name}
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-label={`改 ${entry.name}`}
                      onClick={() => {
                        setEditingId(entry.id);
                        setDraft(draftFromEntry(entry));
                        setFormError("");
                        setShowForm(true);
                      }}
                      className="h-12 rounded-2xl bg-[var(--surface-alt)] font-extrabold active:scale-[0.98]"
                    >
                      改
                    </button>
                    <button
                      type="button"
                      aria-label={`刪除 ${entry.name}`}
                      onClick={() => setConfirmDeleteId(entry.id)}
                      className="h-12 rounded-2xl bg-[var(--surface-alt)] font-extrabold text-[var(--danger)] active:scale-[0.98]"
                    >
                      刪除
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <NutritionHistory
        days={days}
        mode={historyMode}
        onMode={setHistoryMode}
        onPickDay={(key) => setDate(key)}
      />
    </div>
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
      <div className="grid grid-cols-4 gap-2">
        {items.map((item) => (
          <div key={item.label} className="rounded-2xl bg-[var(--surface-alt)] px-1 py-2.5 text-center">
            <p className="truncate text-base leading-tight font-black text-[var(--accent)] sm:text-xl">
              {item.value}
            </p>
            <p className="mt-0.5 text-[11px] leading-tight font-bold text-[var(--dim)]">
              {item.label}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-xs font-bold text-[var(--dim)]">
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
    <section aria-label="飲食歷史" className="mt-6">
      <h3 className="text-xl font-black">飲食歷史</h3>
      <nav aria-label="飲食歷史睇法" className="mt-2 grid grid-cols-3 gap-2">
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
            className={`h-12 rounded-2xl border-2 text-lg font-black active:scale-95 ${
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
        <p className="mt-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 text-center font-bold text-[var(--dim)]">
          未有飲食記錄，加咗食物之後，呢度會按日、週、月睇返平均。
        </p>
      ) : mode === "day" ? (
        <div className="mt-3 flex flex-col gap-2">
          {days.map((day) => (
            <button
              key={day.date}
              type="button"
              aria-label={`睇 ${dateLabel(day.date)} 飲食，${fmt(day.kcal)} kcal，蛋白質 ${fmt1(day.proteinG)}g`}
              onClick={() => onPickDay(day.date)}
              className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 text-left active:scale-[0.99]"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-black">{dateLabel(day.date)}</span>
                <span className="font-black text-[var(--accent)]">{fmt(day.kcal)} kcal</span>
              </span>
              <span className="mt-1 block font-bold text-[var(--dim)]">
                蛋白質 {fmt1(day.proteinG)}g · 碳水 {fmt1(day.carbsG)}g · 脂肪 {fmt1(day.fatG)}g
                · {day.entryCount} 樣食物
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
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
                className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <h4 className="text-lg font-black">{title}</h4>
                <div className="mt-2">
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
