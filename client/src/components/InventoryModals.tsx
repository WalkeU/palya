import { FormEvent, useRef, useState } from "react";
import type { InventoryAllocation, InventoryItem } from "../types";
import { api, ApiError } from "../api/client";
import { ConfirmDialog } from "./ConfirmDialog";
import { useClickOutside } from "../hooks/useClickOutside";
import { useEscapeToClose } from "../hooks/useEscapeToClose";
import { useUnsavedGuard } from "../hooks/useUnsavedGuard";
import { formatGrouped, todayIso } from "../utils/format";
import { normalize } from "../utils/text";

const inputClass =
  "w-full rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100";
const labelClass =
  "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500";

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 7);
}

function ModalShell({
  title,
  onClose,
  onSubmit,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  useClickOutside(formRef, onClose);

  return (
    <>
      <div className="fixed inset-0 z-30 bg-night/25 animate-fade-in" />
      <div className="fixed inset-0 z-40 flex items-center justify-center px-4 py-6">
        <form
          ref={formRef}
          onSubmit={onSubmit}
          noValidate
          className={`max-h-full w-full ${wide ? "max-w-2xl" : "max-w-md"} animate-rise-in overflow-y-auto rounded-2xl border border-ink-100 bg-surface p-6 shadow-panel`}
        >
          <h2 className="mb-4 font-display text-xl font-medium text-ink-950">{title}</h2>
          {children}
        </form>
      </div>
    </>
  );
}

function QuantityInput({
  id,
  value,
  onChange,
  min,
  max,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  min: number;
  max?: number;
  invalid?: boolean;
  describedBy?: string;
}) {
  const n = Number(value) || 0;
  const step = (delta: number) => {
    let next = Math.max(min, n + delta);
    if (max !== undefined) next = Math.min(max, next);
    onChange(String(next));
  };
  const stepButton =
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-ink-100 bg-ink-50/60 text-lg text-ink-700 transition hover:bg-ink-100 disabled:opacity-40";
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => step(-1)}
        disabled={n <= min}
        aria-label="Eggyel kevesebb"
        className={stepButton}
      >
        −
      </button>
      <div className="relative flex-1">
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(digitsOnly(e.target.value))}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className={`${inputClass} pr-10 text-center tabular-nums`}
          placeholder="0"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-ink-500">
          db
        </span>
      </div>
      <button
        type="button"
        onClick={() => step(1)}
        disabled={max !== undefined && n >= max}
        aria-label="Eggyel több"
        className={stepButton}
      >
        +
      </button>
    </div>
  );
}

function ModalActions({
  onDelete,
  deleteLabel,
  onClose,
  submitting,
  submitLabel,
}: {
  onDelete?: () => void;
  deleteLabel?: string;
  onClose: () => void;
  submitting: boolean;
  submitLabel: string;
}) {
  return (
    <div className="flex items-center gap-2">
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="rounded-lg px-2 py-2 text-sm font-medium text-scale-1 transition hover:bg-scale-1/10"
        >
          {deleteLabel}
        </button>
      )}
      <div className="ml-auto flex gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-3.5 py-2 text-sm font-medium text-ink-500 transition hover:text-ink-900"
        >
          Mégse
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-night px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600 disabled:opacity-60"
        >
          {submitting ? "Mentés…" : submitLabel}
        </button>
      </div>
    </div>
  );
}

function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="mb-4 rounded-lg bg-scale-1/10 px-3 py-2 text-sm text-scale-1">
      {message}
    </div>
  );
}

type HoldingRow = {
  key: string;
  name: string;
  /** Count when the panel opened; rows whose value differs get saved. */
  original: number;
  value: string;
  /** Typed in via "Más átvevő" rather than an existing holder/customer. */
  added?: boolean;
};

function buildRows(item: InventoryItem | undefined, customerNames: string[]): HoldingRow[] {
  const map = new Map<string, HoldingRow>();
  for (const a of item?.allocations ?? []) {
    const key = normalize(a.holder);
    const row = map.get(key) ?? { key, name: a.holder.trim(), original: 0, value: "0" };
    row.original += a.quantity;
    row.value = String(row.original);
    map.set(key, row);
  }
  for (const name of customerNames) {
    const key = normalize(name);
    if (key && !map.has(key)) map.set(key, { key, name: name.trim(), original: 0, value: "0" });
  }
  // Fixed at open time (holders first, biggest first, then A-Z), so rows don't
  // jump around while you're typing into them.
  return [...map.values()].sort(
    (a, b) =>
      Number(b.original > 0) - Number(a.original > 0) ||
      b.original - a.original ||
      a.name.localeCompare(b.name, "hu-HU")
  );
}

function RowStepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const n = Number(value) || 0;
  const btn =
    "flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-base text-ink-700 transition hover:bg-ink-100 disabled:opacity-30";
  return (
    <div className="flex shrink-0 items-center rounded-lg border border-ink-100 bg-surface">
      <button
        type="button"
        onClick={() => onChange(String(Math.max(0, n - 1)))}
        disabled={n <= 0}
        aria-label={`${label}: eggyel kevesebb`}
        className={btn}
      >
        −
      </button>
      <input
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(digitsOnly(e.target.value) || "0")}
        onFocus={(e) => e.target.select()}
        aria-label={`${label}: darab`}
        className="w-12 bg-transparent text-center text-sm font-semibold tabular-nums text-ink-950 outline-none"
      />
      <button
        type="button"
        onClick={() => onChange(String(n + 1))}
        aria-label={`${label}: eggyel több`}
        className={btn}
      >
        +
      </button>
    </div>
  );
}

/**
 * The item's management panel: its own fields plus every business (and any
 * earlier recipient) with how many they hold, all editable and saved at once.
 */
export function InventoryItemModal({
  item,
  customerNames,
  onClose,
  onSaved,
  onDeleted,
}: {
  /** Omitted for "new item". */
  item?: InventoryItem;
  /** Active customers' display names, listed even when they hold nothing. */
  customerNames: string[];
  onClose: () => void;
  onSaved: (item: InventoryItem, isNew: boolean) => void;
  onDeleted: (id: number) => void;
}) {
  const isNew = !item;
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(item ? String(item.quantity) : "");
  const [note, setNote] = useState(item?.note ?? "");
  const [rows, setRows] = useState<HoldingRow[]>(() => buildRows(item, customerNames));
  const [search, setSearch] = useState("");
  const [onlyHolding, setOnlyHolding] = useState(false);
  const [newHolder, setNewHolder] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; quantity?: string; form?: string }>({});

  const total = Number(quantity) || 0;
  const allocated = rows.reduce((acc, r) => acc + (Number(r.value) || 0), 0);
  const inStock = total - allocated;
  const changed = rows.filter((r) => (Number(r.value) || 0) !== r.original);
  const holdingCount = rows.filter((r) => (Number(r.value) || 0) > 0).length;

  const dirty =
    changed.length > 0 ||
    name !== (item?.name ?? "") ||
    quantity !== (item ? String(item.quantity) : "") ||
    note !== (item?.note ?? "");
  const { guard, confirming, dialog } = useUnsavedGuard(dirty && !submitting);
  const requestClose = () => guard(onClose);
  useEscapeToClose(confirmingDelete || confirming ? () => {} : requestClose);

  const q = normalize(search);
  const visibleRows = rows.filter(
    (r) =>
      (!q || r.key.includes(q)) &&
      (!onlyHolding || (Number(r.value) || 0) > 0 || r.original > 0 || r.added)
  );

  function setRowValue(key: string, value: string) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, value } : r)));
  }

  function addHolder() {
    const trimmed = newHolder.trim();
    if (!trimmed) return;
    const key = normalize(trimmed);
    const existing = rows.find((r) => r.key === key);
    if (existing) {
      // Already listed: bump it and bring it into view instead of duplicating.
      if ((Number(existing.value) || 0) === 0) setRowValue(key, "1");
    } else {
      setRows((prev) => [{ key, name: trimmed, original: 0, value: "1", added: true }, ...prev]);
    }
    setSearch("");
    setNewHolder("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Add meg, mi ez a tétel.";
    if (inStock < 0) {
      next.quantity = `Az átvevőknél összesen ${formatGrouped(allocated)} db van, az összes darab ennél nem lehet kevesebb.`;
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    const fields = { name: name.trim(), quantity: total, note: note.trim() || null };
    const holdings = changed.map((r) => ({ holder: r.name, quantity: Number(r.value) || 0 }));
    try {
      let saved: InventoryItem;
      if (item) {
        saved = (
          await api<{ item: InventoryItem }>(`/api/inventory/${item.id}/bulk`, {
            method: "PUT",
            body: { ...fields, given_on: todayIso(), holdings },
          })
        ).item;
      } else {
        saved = (await api<{ item: InventoryItem }>("/api/inventory", { method: "POST", body: fields }))
          .item;
        if (holdings.length > 0) {
          saved = (
            await api<{ item: InventoryItem }>(`/api/inventory/${saved.id}/bulk`, {
              method: "PUT",
              body: { given_on: todayIso(), holdings },
            })
          ).item;
        }
      }
      onSaved(saved, isNew);
    } catch (err) {
      setErrors({
        form:
          err instanceof ApiError && err.body?.error === "insufficient_stock"
            ? "Nincs ennyi darab: időközben más is módosította. Frissítsd az oldalt."
            : "Nem sikerült menteni a tételt.",
      });
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!item) return;
    try {
      await api(`/api/inventory/${item.id}`, { method: "DELETE" });
      onDeleted(item.id);
    } catch {
      setConfirmingDelete(false);
      setErrors({ form: "Nem sikerült törölni a tételt." });
    }
  }

  return (
    <>
      <ModalShell
        title={isNew ? "Új leltári tétel" : item.name}
        onClose={requestClose}
        onSubmit={handleSubmit}
        wide
      >
        <div className="mb-3.5 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_13rem]">
          <div>
            <label htmlFor="inv-name" className={labelClass}>
              Megnevezés
            </label>
            <input
              id="inv-name"
              autoFocus={isNew}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "inv-name-error" : undefined}
              className={inputClass}
              placeholder="pl. Telefontartó"
            />
            {errors.name && (
              <p id="inv-name-error" className="mt-1 text-xs text-scale-1">
                {errors.name}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="inv-qty" className={labelClass}>
              Összes darab
            </label>
            <QuantityInput
              id="inv-qty"
              value={quantity}
              onChange={setQuantity}
              min={0}
              invalid={!!errors.quantity}
              describedBy={errors.quantity ? "inv-qty-error" : undefined}
            />
          </div>
        </div>
        {errors.quantity && (
          <p id="inv-qty-error" className="-mt-2 mb-3.5 text-xs text-scale-1">
            {errors.quantity}
          </p>
        )}

        <div className="mb-4">
          <label htmlFor="inv-note" className={labelClass}>
            Megjegyzés <span className="font-normal normal-case tracking-normal">(opcionális)</span>
          </label>
          <textarea
            id="inv-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={2000}
            className={`${inputClass} resize-none`}
            placeholder="Hol tároljuk, típus, honnan rendeltük…"
          />
        </div>

        <div
          aria-live="polite"
          className={`mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-lg px-3.5 py-2.5 text-sm ${
            inStock < 0 ? "bg-scale-1/10 text-scale-1" : "bg-ink-50 text-ink-700"
          }`}
        >
          <span>
            Raktáron:{" "}
            <span className="font-semibold tabular-nums">{formatGrouped(inStock)} db</span>
          </span>
          <span>
            Átadva:{" "}
            <span className="font-semibold tabular-nums">{formatGrouped(allocated)} db</span>
            {holdingCount > 0 && ` (${holdingCount} helyen)`}
          </span>
          {changed.length > 0 && (
            <span className="ml-auto text-xs text-ink-500">{changed.length} módosítás mentésre vár</span>
          )}
        </div>

        <section aria-label="Kinél mennyi van" className="mb-5">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className={`${labelClass} !mb-0 mr-auto`}>Kinél mennyi van</h3>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-700">
              <input
                type="checkbox"
                checked={onlyHolding}
                onChange={(e) => setOnlyHolding(e.target.checked)}
                className="h-3.5 w-3.5 cursor-pointer accent-[rgb(var(--brand-500))]"
              />
              Csak akiknél van
            </label>
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Üzlet vagy átvevő keresése…"
            aria-label="Üzlet vagy átvevő keresése"
            className="mb-2 w-full rounded-lg border border-ink-100 bg-surface px-3 py-1.5 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />

          <div className="max-h-[38vh] overflow-y-auto rounded-xl border border-ink-100">
            {visibleRows.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-ink-500">
                {rows.length === 0
                  ? "Még nincs ügyfél vagy átvevő. Lent felvehetsz egyet."
                  : "Nincs találat."}
              </p>
            ) : (
              <ul className="divide-y divide-ink-100">
                {visibleRows.map((r) => {
                  const n = Number(r.value) || 0;
                  const isChanged = n !== r.original;
                  return (
                    <li
                      key={r.key}
                      className={`flex items-center gap-3 py-1.5 pl-4 pr-1.5 ${
                        isChanged ? "bg-scale-3/10" : ""
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block truncate text-sm ${
                            n > 0 ? "font-medium text-ink-950" : "text-ink-500"
                          }`}
                        >
                          {r.name}
                        </span>
                        {isChanged && (
                          <span className="block text-xs text-ink-500">
                            eddig {formatGrouped(r.original)} db
                          </span>
                        )}
                      </span>
                      <RowStepper
                        label={r.name}
                        value={r.value}
                        onChange={(v) => setRowValue(r.key, v)}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="mt-2 flex gap-2">
            <input
              value={newHolder}
              onChange={(e) => setNewHolder(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addHolder();
                }
              }}
              maxLength={120}
              placeholder="Más átvevő (nem ügyfél)…"
              aria-label="Más átvevő neve"
              className="min-w-0 flex-1 rounded-lg border border-ink-100 bg-surface px-3 py-1.5 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            />
            <button
              type="button"
              onClick={addHolder}
              disabled={!newHolder.trim()}
              className="shrink-0 rounded-lg border border-ink-100 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:border-ink-300 hover:text-ink-950 disabled:pointer-events-none disabled:opacity-40"
            >
              Hozzáadás
            </button>
          </div>
        </section>

        <FormError message={errors.form} />
        <ModalActions
          onDelete={isNew ? undefined : () => setConfirmingDelete(true)}
          deleteLabel="Törlés"
          onClose={requestClose}
          submitting={submitting}
          submitLabel={isNew ? "Felvétel" : "Mentés"}
        />
      </ModalShell>

      {dialog}

      {confirmingDelete && item && (
        <ConfirmDialog
          title="Tétel törlése"
          message={`Biztosan törlöd: „${item.name}”? Az átadási bejegyzései is törlődnek. Ez nem vonható vissza.`}
          confirmLabel="Törlés"
          danger
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </>
  );
}

export function AllocationModal({
  item,
  allocation,
  holderSuggestions,
  onClose,
  onSaved,
}: {
  item: InventoryItem;
  /** Omitted for "new hand-out". */
  allocation?: InventoryAllocation;
  holderSuggestions: string[];
  onClose: () => void;
  /** Called with the refreshed item after any change (save or take-back). */
  onSaved: (item: InventoryItem, message: string) => void;
}) {
  const [confirmingReturn, setConfirmingReturn] = useState(false);
  useEscapeToClose(confirmingReturn ? () => {} : onClose);

  const isNew = !allocation;
  // What this entry may grow to: the free stock plus whatever it already holds.
  const maxQty = item.quantity - item.allocated + (allocation?.quantity ?? 0);
  const [holder, setHolder] = useState(allocation?.holder ?? "");
  const [quantity, setQuantity] = useState(
    allocation ? String(allocation.quantity) : maxQty > 0 ? "1" : ""
  );
  const [givenOn, setGivenOn] = useState(allocation ? allocation.given_on ?? "" : todayIso());
  const [note, setNote] = useState(allocation?.note ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ holder?: string; quantity?: string; form?: string }>({});

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const q = Number(quantity) || 0;
    const next: typeof errors = {};
    if (!holder.trim()) next.holder = "Add meg, kinek adtátok.";
    if (q < 1) next.quantity = "Legalább 1 db.";
    else if (q > maxQty) next.quantity = `Csak ${formatGrouped(maxQty)} db van raktáron.`;
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    const body = {
      holder: holder.trim(),
      quantity: q,
      given_on: givenOn || null,
      note: note.trim() || null,
    };
    try {
      const data = allocation
        ? await api<{ item: InventoryItem }>(`/api/inventory/allocations/${allocation.id}`, {
            method: "PATCH",
            body,
          })
        : await api<{ item: InventoryItem }>(`/api/inventory/${item.id}/allocations`, {
            method: "POST",
            body,
          });
      onSaved(
        data.item,
        allocation ? "Átadás módosítva" : `${formatGrouped(q)} db átadva: ${body.holder}`
      );
    } catch (err) {
      setErrors({
        form:
          err instanceof ApiError && err.body?.error === "insufficient_stock"
            ? "Időközben elfogyott a készlet. Frissítsd az oldalt."
            : "Nem sikerült menteni az átadást.",
      });
      setSubmitting(false);
    }
  }

  async function handleReturn() {
    if (!allocation) return;
    try {
      const data = await api<{ item: InventoryItem }>(
        `/api/inventory/allocations/${allocation.id}`,
        { method: "DELETE" }
      );
      onSaved(data.item, `${formatGrouped(allocation.quantity)} db visszavéve a raktárba`);
    } catch {
      setConfirmingReturn(false);
      setErrors({ form: "Nem sikerült visszavenni." });
    }
  }

  return (
    <>
      <ModalShell
        title={isNew ? `Átadás: ${item.name}` : `Átadás szerkesztése: ${item.name}`}
        onClose={onClose}
        onSubmit={handleSubmit}
      >
        <div className="mb-3.5">
          <label htmlFor="alloc-holder" className={labelClass}>
            Kinél van
          </label>
          <input
            id="alloc-holder"
            autoFocus={isNew}
            list="alloc-holder-suggestions"
            value={holder}
            onChange={(e) => setHolder(e.target.value)}
            maxLength={120}
            autoComplete="off"
            aria-invalid={!!errors.holder}
            aria-describedby={errors.holder ? "alloc-holder-error" : undefined}
            className={inputClass}
            placeholder="Ügyfél, partner vagy bárki"
          />
          <datalist id="alloc-holder-suggestions">
            {holderSuggestions.map((h) => (
              <option key={h} value={h} />
            ))}
          </datalist>
          {errors.holder && (
            <p id="alloc-holder-error" className="mt-1 text-xs text-scale-1">
              {errors.holder}
            </p>
          )}
        </div>

        <div className="mb-3.5 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <div>
            <label htmlFor="alloc-qty" className={labelClass}>
              Darab
            </label>
            <QuantityInput
              id="alloc-qty"
              value={quantity}
              onChange={setQuantity}
              min={1}
              max={Math.max(1, maxQty)}
              invalid={!!errors.quantity}
              describedBy="alloc-qty-hint"
            />
            <p
              id="alloc-qty-hint"
              className={`mt-1 text-xs ${errors.quantity ? "text-scale-1" : "text-ink-500"}`}
            >
              {errors.quantity ?? `Legfeljebb ${formatGrouped(maxQty)} db`}
            </p>
          </div>
          <div>
            <label htmlFor="alloc-date" className={labelClass}>
              Dátum
            </label>
            <input
              id="alloc-date"
              type="date"
              value={givenOn}
              onChange={(e) => setGivenOn(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
        </div>

        <div className="mb-5">
          <label htmlFor="alloc-note" className={labelClass}>
            Megjegyzés <span className="font-normal normal-case tracking-normal">(opcionális)</span>
          </label>
          <textarea
            id="alloc-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={1000}
            className={`${inputClass} resize-none`}
            placeholder="Melyik telephelyre, ajándék vagy kölcsön…"
          />
        </div>

        <FormError message={errors.form} />
        <ModalActions
          onDelete={isNew ? undefined : () => setConfirmingReturn(true)}
          deleteLabel="Visszavétel"
          onClose={onClose}
          submitting={submitting}
          submitLabel={isNew ? "Átadás" : "Mentés"}
        />
      </ModalShell>

      {confirmingReturn && allocation && (
        <ConfirmDialog
          title="Visszavétel a raktárba"
          message={`${formatGrouped(allocation.quantity)} db „${item.name}” visszakerül a raktárba, a bejegyzés („${allocation.holder}”) törlődik.`}
          confirmLabel="Visszavétel"
          onConfirm={handleReturn}
          onCancel={() => setConfirmingReturn(false)}
        />
      )}
    </>
  );
}
