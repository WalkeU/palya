import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "../api/client";
import { useToast } from "../context/ToastContext";
import { setStages, useStages } from "../utils/stages";
import type { AppSettings, Customer, MilestoneMap } from "../types";
import { ConfirmDialog } from "./ConfirmDialog";

/** Local editing row; `uid` is a stable React key (the saved key, or a temp id). */
type Draft = { uid: string; key?: string; label: string };
type DraftMap = Record<string, Draft[]>;

export const MAX_MILESTONES = 10;
const MAX_LABEL = 40;

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-1 focus-visible:ring-offset-surface";

let uidCounter = 0;

function toDraft(map: MilestoneMap): DraftMap {
  const out: DraftMap = {};
  for (const [stage, list] of Object.entries(map)) {
    out[stage] = list.map((m) => ({ uid: m.key, key: m.key, label: m.label }));
  }
  return out;
}

/** Comparable shape: empty stages dropped, labels trimmed. */
function serialize(map: DraftMap, stageKeys: string[]): string {
  return JSON.stringify(
    stageKeys
      .filter((k) => (map[k] ?? []).length > 0)
      .map((k) => [k, map[k].map((m) => [m.key ?? null, m.label.trim()])])
  );
}

/**
 * Edits the per-stage steps ("Lépések") of the customer board. Each customer
 * stage can have up to 10 ordered steps; the board card shows them as a
 * progress bar. Saved as the `customerMilestones` app setting.
 */
export function MilestonesEditor({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { showToast } = useToast();
  const { customerStages } = useStages();
  const stageKeys = useMemo(() => customerStages.map((s) => s.key), [customerStages]);

  const [saved, setSaved] = useState<DraftMap>({});
  const [draft, setDraft] = useState<DraftMap>({});
  const [loadState, setLoadState] = useState<"loading" | "error" | "ready">("loading");
  const [activeStage, setActiveStage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<string | null>(null);
  const [focusUid, setFocusUid] = useState<string | null>(null);
  const inputRefs = useRef(new Map<string, HTMLInputElement>());

  const load = useCallback(() => {
    setLoadState("loading");
    api<AppSettings>("/api/settings")
      .then((d) => {
        const m = toDraft(d.customerMilestones ?? {});
        setSaved(m);
        setDraft(m);
        setLoadState("ready");
      })
      .catch(() => setLoadState("error"));
  }, []);

  useEffect(load, [load]);

  const stage = activeStage && stageKeys.includes(activeStage) ? activeStage : stageKeys[0];
  const rows = (stage && draft[stage]) || [];

  const ready = loadState === "ready";
  const dirty = ready && serialize(draft, stageKeys) !== serialize(saved, stageKeys);

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!focusUid) return;
    inputRefs.current.get(focusUid)?.focus();
    setFocusUid(null);
  }, [focusUid, draft]);

  // Empty names (after a save attempt) and duplicates within one stage.
  const errors = useMemo(() => {
    const out = new Map<string, string>();
    for (const list of Object.values(draft)) {
      const seen = new Map<string, number>();
      list.forEach((m) => {
        const n = m.label.trim().toLocaleLowerCase("hu");
        if (n) seen.set(n, (seen.get(n) ?? 0) + 1);
      });
      list.forEach((m) => {
        const n = m.label.trim().toLocaleLowerCase("hu");
        if (!n) {
          if (submitted) out.set(m.uid, "Adj nevet a lépésnek.");
        } else if ((seen.get(n) ?? 0) > 1) {
          out.set(m.uid, "Már van ilyen nevű lépés ebben a fázisban.");
        }
      });
    }
    return out;
  }, [draft, submitted]);

  function updateStage(fn: (list: Draft[]) => Draft[]) {
    if (!stage) return;
    setDraft((prev) => ({ ...prev, [stage]: fn(prev[stage] ?? []) }));
    setSaveError(null);
  }

  function add() {
    if (rows.length >= MAX_MILESTONES) return;
    const uid = `new-${++uidCounter}`;
    updateStage((l) => [...l, { uid, label: "" }]);
    setFocusUid(uid);
  }

  function move(uid: string, delta: number) {
    updateStage((l) => {
      const i = l.findIndex((m) => m.uid === uid);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= l.length) return l;
      const next = [...l];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  function remove(uid: string) {
    updateStage((l) => l.filter((m) => m.uid !== uid));
  }

  function discard() {
    setDraft(saved);
    setSubmitted(false);
    setSaveError(null);
  }

  async function requestSave() {
    setSubmitted(true);
    setSaveError(null);
    const relevant = stageKeys.flatMap((k) => draft[k] ?? []);
    const blocking =
      relevant.some((m) => !m.label.trim()) ||
      stageKeys.some((k) => {
        const names = (draft[k] ?? []).map((m) => m.label.trim().toLocaleLowerCase("hu"));
        return new Set(names).size !== names.length;
      });
    if (blocking) {
      const badStage = stageKeys.find((k) =>
        (draft[k] ?? []).some(
          (m, i, l) =>
            !m.label.trim() ||
            l.findIndex(
              (o) =>
                o.label.trim().toLocaleLowerCase("hu") === m.label.trim().toLocaleLowerCase("hu")
            ) !== i
        )
      );
      if (badStage) setActiveStage(badStage);
      return;
    }

    // Deleting a step drops its ticks; say how many customers that touches.
    const keptKeys = new Set(relevant.map((m) => m.key).filter(Boolean));
    const removedKeys = Object.values(saved)
      .flat()
      .map((m) => m.key!)
      .filter((k) => !keptKeys.has(k));
    if (removedKeys.length > 0) {
      setSaving(true);
      let count: number | null = null;
      try {
        const d = await api<{ customers: Customer[] }>("/api/customers");
        const removed = new Set(removedKeys);
        count = d.customers.filter((c) => c.milestones_done.some((k) => removed.has(k))).length;
      } catch {
        count = null;
      }
      setSaving(false);
      if (count !== 0) {
        setPendingConfirm(
          count === null
            ? "A törölt lépések pipái elvesznek."
            : `A törölt ${removedKeys.length === 1 ? "lépés" : "lépések"} ${count} ügyfélnél ki ${
                count === 1 ? "van" : "vannak"
              } pipálva. Mentés után ezek a pipák elvesznek.`
        );
        return;
      }
    }
    await save();
  }

  async function save() {
    setPendingConfirm(null);
    setSaving(true);
    try {
      const body: Record<string, { key?: string; label: string }[]> = {};
      for (const k of stageKeys) {
        const list = draft[k] ?? [];
        if (list.length === 0) continue;
        body[k] = list.map((m) => ({ ...(m.key ? { key: m.key } : {}), label: m.label.trim() }));
      }
      const next = await api<AppSettings>("/api/settings", {
        method: "PATCH",
        body: { customerMilestones: body },
      });
      setStages(next);
      const m = toDraft(next.customerMilestones);
      setSaved(m);
      setDraft(m);
      setSubmitted(false);
      showToast("Lépések elmentve");
    } catch (err) {
      setSaveError(
        err instanceof ApiError && err.status === 400
          ? "A szerver nem fogadta el a listát. Ellenőrizd a neveket, és próbáld újra."
          : "Nem sikerült menteni. Próbáld újra."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loadState === "loading") {
    return (
      <div aria-busy="true" aria-label="Lépések betöltése" className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-11 animate-pulse rounded-xl bg-ink-100/70" />
        ))}
      </div>
    );
  }

  if (loadState === "error") {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-scale-1/10 px-3 py-2.5 text-sm text-scale-1">
        Nem sikerült betölteni a lépéseket.
        <button
          type="button"
          onClick={load}
          className={`rounded-md font-medium underline underline-offset-2 ${focusRing}`}
        >
          Újra
        </button>
      </div>
    );
  }

  const atMax = rows.length >= MAX_MILESTONES;

  return (
    <div>
      {/* Stage picker: which column's steps are being edited. */}
      <div role="tablist" aria-label="Fázis" className="mb-3 flex flex-wrap gap-1.5">
        {customerStages.map((s) => {
          const active = s.key === stage;
          const count = (draft[s.key] ?? []).length;
          return (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveStage(s.key)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${focusRing}`}
              style={{
                borderColor: active ? s.accent : "rgb(var(--ink-100))",
                backgroundColor: active ? `${s.accent}14` : "rgb(var(--surface))",
                color: active ? "rgb(var(--ink-950))" : "rgb(var(--ink-700))",
              }}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.accent }} />
              {s.label}
              {count > 0 && <span className="tabular-nums text-ink-500">{count}</span>}
            </button>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-ink-100 px-3.5 py-4 text-center text-xs text-ink-500">
          Ennek a fázisnak nincsenek lépései, a kártyái változatlanok.
        </p>
      ) : (
        <ol className="space-y-2" aria-label="Lépések sorrendben">
          {rows.map((m, i) => {
            const error = errors.get(m.uid);
            const name = m.label.trim() || "Névtelen lépés";
            return (
              <li key={m.uid} className="rounded-xl border border-ink-100 bg-surface">
                <div className="flex items-center gap-1 p-1 sm:gap-1.5 sm:p-1.5">
                  <span className="w-6 shrink-0 text-center text-xs tabular-nums text-ink-300">
                    {i + 1}.
                  </span>
                  <input
                    ref={(el) => {
                      if (el) inputRefs.current.set(m.uid, el);
                      else inputRefs.current.delete(m.uid);
                    }}
                    type="text"
                    value={m.label}
                    maxLength={MAX_LABEL}
                    placeholder="Lépés neve, pl. Designok megvannak"
                    aria-label="Lépés neve"
                    aria-invalid={!!error}
                    autoComplete="off"
                    onChange={(e) =>
                      updateStage((l) =>
                        l.map((x) => (x.uid === m.uid ? { ...x, label: e.target.value } : x))
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (i === rows.length - 1) {
                          if (m.label.trim()) add();
                        } else {
                          inputRefs.current.get(rows[i + 1].uid)?.focus();
                        }
                      }
                    }}
                    className={`h-11 min-w-0 flex-1 rounded-lg border bg-ink-50/60 px-3 text-sm text-ink-900 outline-none transition placeholder:text-ink-300 focus:bg-surface focus:ring-2 sm:h-9 ${
                      error
                        ? "border-scale-1/60 focus:border-scale-1 focus:ring-scale-1/20"
                        : "border-ink-100 focus:border-brand-400 focus:ring-brand-100"
                    }`}
                  />
                  <IconButton
                    label={`${name} feljebb`}
                    disabled={i === 0}
                    onClick={() => move(m.uid, -1)}
                    path="M18 15l-6-6-6 6"
                  />
                  <IconButton
                    label={`${name} lejjebb`}
                    disabled={i === rows.length - 1}
                    onClick={() => move(m.uid, 1)}
                    path="M6 9l6 6 6-6"
                  />
                  <IconButton
                    label={`${name} törlése`}
                    danger
                    onClick={() => remove(m.uid)}
                    path="M6 6l12 12M18 6L6 18"
                  />
                </div>
                {error && <p className="px-3 pb-2 text-xs text-scale-1 sm:pl-10">{error}</p>}
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          onClick={add}
          disabled={atMax || !stage}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-ink-700 transition hover:bg-ink-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent sm:min-h-[36px] ${focusRing}`}
        >
          <span aria-hidden="true" className="text-base leading-none">+</span> Új lépés
        </button>
        <span className="text-xs tabular-nums text-ink-500" aria-live="polite">
          {atMax
            ? `Elérted a maximumot (${MAX_MILESTONES} lépés).`
            : `${rows.length} / ${MAX_MILESTONES}`}
        </span>
      </div>

      {saveError && (
        <div role="alert" className="mt-3 rounded-lg bg-scale-1/10 px-3 py-2 text-sm text-scale-1">
          {saveError}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-ink-100 pt-4">
        {dirty && (
          <span className="flex items-center gap-1.5 text-xs text-ink-500" aria-live="polite">
            <span className="h-1.5 w-1.5 rounded-full bg-scale-3" aria-hidden="true" />
            Nem mentett módosítások
          </span>
        )}
        {dirty && (
          <button
            type="button"
            onClick={discard}
            disabled={saving}
            className={`min-h-[44px] rounded-lg px-3 text-sm font-medium text-ink-500 transition hover:text-ink-900 disabled:opacity-50 sm:min-h-[36px] ${focusRing}`}
          >
            Elvetés
          </button>
        )}
        <button
          type="button"
          onClick={requestSave}
          disabled={saving || !dirty}
          className={`min-h-[44px] rounded-lg bg-night px-4 text-sm font-medium text-white transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-night sm:min-h-[36px] ${focusRing}`}
        >
          {saving ? "Mentés…" : "Mentés"}
        </button>
      </div>

      {pendingConfirm && (
        <ConfirmDialog
          title="Lépés törlése"
          message={pendingConfirm}
          confirmLabel="Mentés"
          danger
          onConfirm={save}
          onCancel={() => setPendingConfirm(null)}
        />
      )}
    </div>
  );
}

function IconButton({
  label,
  path,
  onClick,
  disabled,
  danger,
}: {
  label: string;
  path: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`flex h-11 w-8 shrink-0 items-center justify-center rounded-lg text-ink-500 transition disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent sm:h-9 ${
        danger ? "hover:bg-scale-1/10 hover:text-scale-1" : "hover:bg-ink-50 hover:text-ink-900"
      } ${focusRing}`}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d={path} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
