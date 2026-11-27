import { useEffect, useMemo, useState } from "react";
import type { Customer, InventoryAllocation, InventoryItem } from "../types";
import { api } from "../api/client";
import { useToast } from "../context/ToastContext";
import { TopBar } from "../components/TopBar";
import { AllocationModal, InventoryItemModal } from "../components/InventoryModals";
import { formatDayLabel, formatGrouped } from "../utils/format";
import { normalize } from "../utils/text";

type View = "items" | "holders";

function formatShortDate(iso: string): string {
  // formatDayLabel adds the weekday; a list row only needs the date itself.
  return formatDayLabel(iso).replace(/,\s*[^,]+$/, "");
}

/** Arrow leaving a box: "this goes from our stock to someone". */
function HandOverIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M21 12V7a2 2 0 0 0-1.1-1.79l-7-3.5a2 2 0 0 0-1.8 0l-7 3.5A2 2 0 0 0 3 7v10a2 2 0 0 0 1.1 1.79l7 3.5M3.3 6.2 12 10.5l8.7-4.3M12 10.5V22M15 18h7m-3-3 3 3-3 3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StockBar({ quantity, allocated }: { quantity: number; allocated: number }) {
  const pct = quantity > 0 ? Math.min(100, (allocated / quantity) * 100) : 0;
  return (
    // Spans: it renders inside the card's button. The numbers next to it
    // already say the same, so it's hidden from screen readers.
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-ink-100" aria-hidden="true">
      <span
        className="block h-full rounded-full bg-scale-4 transition-all"
        style={{ width: `${pct}%` }}
      />
    </span>
  );
}

function AllocationRow({
  allocation,
  label,
  onClick,
}: {
  allocation: InventoryAllocation;
  /** Main text: the holder (item view) or the item name (holder view). */
  label: string;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-ink-50 focus-visible:bg-ink-50 focus-visible:outline-none"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-ink-950">{label}</span>
          {(allocation.given_on || allocation.note) && (
            <span className="block truncate text-xs text-ink-500">
              {allocation.given_on && formatShortDate(allocation.given_on)}
              {allocation.given_on && allocation.note && " · "}
              {allocation.note}
            </span>
          )}
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-ink-950">
          {formatGrouped(allocation.quantity)} db
        </span>
      </button>
    </li>
  );
}

function ItemCard({
  item,
  onEdit,
  onAllocate,
  onEditAllocation,
}: {
  item: InventoryItem;
  onEdit: () => void;
  onAllocate: () => void;
  onEditAllocation: (a: InventoryAllocation) => void;
}) {
  const inStock = item.quantity - item.allocated;
  return (
    <section
      aria-label={item.name}
      className="overflow-hidden rounded-2xl border border-ink-100 bg-surface shadow-card"
    >
      <div className="relative">
        {/* The whole upper part opens the management panel; the hand-over
            button sits on top of it rather than inside (no nested buttons). */}
        <button
          type="button"
          onClick={onEdit}
          title="Kezelés: kinél mennyi van"
          className="block w-full p-4 text-left transition hover:bg-ink-50 focus-visible:bg-ink-50 focus-visible:outline-none sm:p-5"
        >
          <span className="block pr-44">
            <span className="block truncate text-base font-medium text-ink-950">{item.name}</span>
            {item.note && (
              <span className="mt-0.5 block whitespace-pre-line text-xs text-ink-500">
                {item.note}
              </span>
            )}
          </span>

          <span className="mt-4 flex items-end justify-between gap-4">
            <span>
              <span className="block text-xs font-semibold uppercase tracking-wide text-ink-500">
                Raktáron
              </span>
              <span
                className={`block font-display text-2xl font-medium tabular-nums ${
                  inStock > 0 ? "text-ink-950" : "text-ink-500"
                }`}
              >
                {formatGrouped(inStock)}
                <span className="ml-1 text-sm font-normal text-ink-500">db</span>
              </span>
            </span>
            <span className="pb-1 text-right text-xs text-ink-500">
              <span className="font-medium tabular-nums text-ink-700">
                {formatGrouped(item.allocated)}
              </span>{" "}
              átadva ·{" "}
              <span className="font-medium tabular-nums text-ink-700">
                {formatGrouped(item.quantity)}
              </span>{" "}
              összesen
            </span>
          </span>
          <span className="mt-2 block">
            <StockBar quantity={item.quantity} allocated={item.allocated} />
          </span>
        </button>
        <button
          type="button"
          onClick={onAllocate}
          disabled={inStock <= 0}
          title={inStock <= 0 ? "Nincs raktáron" : "Darabok átadása valakinek"}
          className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-lg border border-ink-100 bg-surface px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:border-ink-300 hover:text-ink-950 disabled:pointer-events-none disabled:opacity-40 sm:right-5 sm:top-5"
        >
          <HandOverIcon />
          Átadás valakinek
        </button>
      </div>

      {item.allocations.length > 0 && (
        <ul className="divide-y divide-ink-100 border-t border-ink-100">
          {item.allocations.map((a) => (
            <AllocationRow
              key={a.id}
              allocation={a}
              label={a.holder}
              onClick={() => onEditAllocation(a)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

type HolderGroup = {
  key: string;
  name: string;
  total: number;
  entries: { item: InventoryItem; allocation: InventoryAllocation }[];
};

export default function Inventory() {
  const { showToast } = useToast();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState<View>("items");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [allocating, setAllocating] = useState<{
    item: InventoryItem;
    allocation?: InventoryAllocation;
  } | null>(null);

  useEffect(() => {
    Promise.all([
      api<{ items: InventoryItem[] }>("/api/inventory"),
      // Only feeds holder name suggestions, so a failure here isn't fatal.
      api<{ customers: Customer[] }>("/api/customers").catch(() => ({ customers: [] })),
    ])
      .then(([inv, cust]) => {
        setItems(inv.items);
        setCustomers(cust.customers);
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  const modalOpen = creating || editingItem !== null || allocating !== null;
  useEffect(() => {
    if (modalOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "n" && e.key !== "N") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      e.preventDefault();
      setCreating(true);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [modalOpen]);

  // "Every business": active customers, by business name when there is one.
  const customerNames = useMemo(
    () =>
      customers
        .filter((c) => !c.closed_reason)
        .map((c) => (c.business || c.name || "").trim())
        .filter(Boolean),
    [customers]
  );

  const holderSuggestions = useMemo(() => {
    const seen = new Map<string, string>();
    const add = (name: string | null | undefined) => {
      if (!name?.trim()) return;
      const key = normalize(name);
      if (!seen.has(key)) seen.set(key, name.trim());
    };
    // Previous holders first: they're the likeliest repeat recipients.
    for (const i of items) for (const a of i.allocations) add(a.holder);
    for (const c of customers) {
      add(c.business);
      add(c.name);
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, "hu-HU"));
  }, [items, customers]);

  const q = normalize(search);

  const filteredItems = useMemo(() => {
    if (!q) return items;
    return items.filter(
      (i) =>
        normalize(i.name).includes(q) ||
        normalize(i.note ?? "").includes(q) ||
        i.allocations.some(
          (a) => normalize(a.holder).includes(q) || normalize(a.note ?? "").includes(q)
        )
    );
  }, [items, q]);

  const holders = useMemo(() => {
    const map = new Map<string, HolderGroup>();
    for (const item of items) {
      for (const a of item.allocations) {
        const key = normalize(a.holder);
        const group = map.get(key) ?? { key, name: a.holder.trim(), total: 0, entries: [] };
        group.total += a.quantity;
        group.entries.push({ item, allocation: a });
        map.set(key, group);
      }
    }
    let list = [...map.values()];
    if (q) {
      list = list.filter(
        (g) => g.key.includes(q) || g.entries.some((e) => normalize(e.item.name).includes(q))
      );
    }
    return list.sort((a, b) => a.name.localeCompare(b.name, "hu-HU"));
  }, [items, q]);

  const totals = useMemo(
    () =>
      items.reduce(
        (acc, i) => ({ quantity: acc.quantity + i.quantity, allocated: acc.allocated + i.allocated }),
        { quantity: 0, allocated: 0 }
      ),
    [items]
  );

  function replaceItem(next: InventoryItem) {
    setItems((prev) => {
      const exists = prev.some((i) => i.id === next.id);
      const list = exists ? prev.map((i) => (i.id === next.id ? next : i)) : [...prev, next];
      return list.sort((a, b) => a.name.localeCompare(b.name, "hu-HU"));
    });
  }

  const empty = view === "items" ? filteredItems.length === 0 : holders.length === 0;

  return (
    <div className="flex h-screen flex-col">
      <TopBar />

      <div className="border-b border-ink-100 bg-surface px-3 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Nézet"
            className="flex rounded-lg bg-ink-100 p-0.5 text-xs font-medium"
          >
            {[
              { key: "items" as const, label: "Tételek" },
              { key: "holders" as const, label: "Kinél mi van" },
            ].map((o) => {
              const active = view === o.key;
              return (
                <button
                  key={o.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setView(o.key)}
                  className="rounded-md px-3 py-1.5 transition"
                  style={{
                    backgroundColor: active ? "rgb(var(--surface))" : "transparent",
                    color: active ? "rgb(var(--ink-950))" : "rgb(var(--ink-500))",
                    boxShadow: active ? "0 1px 2px rgba(20, 23, 28, 0.08)" : "none",
                  }}
                >
                  {o.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-1 items-center justify-end gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Keresés…"
              aria-label="Keresés a leltárban"
              className="min-w-0 flex-1 rounded-lg border border-ink-100 bg-surface px-3 py-1.5 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100 sm:max-w-xs"
            />
            <button
              type="button"
              onClick={() => setCreating(true)}
              title="Új tétel (N)"
              className="shrink-0 rounded-lg bg-night px-3.5 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
            >
              + Új tétel
            </button>
          </div>
        </div>
      </div>

      <main className="flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6">
        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-ink-500">
            Betöltés…
          </div>
        ) : loadError ? (
          <div className="flex h-full items-center justify-center text-sm text-ink-500">
            Nem sikerült betölteni a leltárt. Frissítsd az oldalt.
          </div>
        ) : (
          <div className="mx-auto max-w-[1100px]">
            {items.length > 0 && (
              <p className="mb-4 px-1 text-xs text-ink-500">
                {items.length} tétel ·{" "}
                <span className="font-medium tabular-nums text-ink-700">
                  {formatGrouped(totals.quantity - totals.allocated)}
                </span>{" "}
                db raktáron ·{" "}
                <span className="font-medium tabular-nums text-ink-700">
                  {formatGrouped(totals.allocated)}
                </span>{" "}
                db átadva
              </p>
            )}

            {empty ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-ink-300/70 px-6 py-14 text-center">
                <p className="text-sm text-ink-500">
                  {q
                    ? "Nincs a keresésnek megfelelő találat."
                    : view === "holders"
                      ? "Még senkinek nem adtatok át semmit."
                      : "Még nincs tétel a leltárban."}
                </p>
                {q ? (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="rounded-lg px-3 py-1.5 text-sm font-medium text-brand-600 transition hover:bg-brand-100"
                  >
                    Keresés törlése
                  </button>
                ) : (
                  view === "items" && (
                    <button
                      type="button"
                      onClick={() => setCreating(true)}
                      className="rounded-lg bg-night px-3.5 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
                    >
                      + Első tétel felvétele
                    </button>
                  )
                )}
              </div>
            ) : view === "items" ? (
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
                {filteredItems.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    onEdit={() => setEditingItem(item)}
                    onAllocate={() => setAllocating({ item })}
                    onEditAllocation={(allocation) => setAllocating({ item, allocation })}
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
                {holders.map((g) => (
                  <section
                    key={g.key}
                    aria-label={g.name}
                    className="overflow-hidden rounded-2xl border border-ink-100 bg-surface shadow-card"
                  >
                    <div className="flex items-baseline justify-between gap-3 px-4 pb-2 pt-4">
                      <h2 className="truncate text-base font-medium text-ink-950">{g.name}</h2>
                      <span className="shrink-0 text-xs text-ink-500">
                        <span className="font-medium tabular-nums text-ink-700">
                          {formatGrouped(g.total)}
                        </span>{" "}
                        db összesen
                      </span>
                    </div>
                    <ul className="divide-y divide-ink-100 border-t border-ink-100">
                      {g.entries.map(({ item, allocation }) => (
                        <AllocationRow
                          key={allocation.id}
                          allocation={allocation}
                          label={item.name}
                          onClick={() => setAllocating({ item, allocation })}
                        />
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {(creating || editingItem) && (
        <InventoryItemModal
          item={editingItem ?? undefined}
          customerNames={customerNames}
          onClose={() => {
            setCreating(false);
            setEditingItem(null);
          }}
          onSaved={(item, isNew) => {
            replaceItem(item);
            setCreating(false);
            setEditingItem(null);
            showToast(isNew ? "Tétel felvéve" : "Tétel mentve");
          }}
          onDeleted={(id) => {
            setItems((prev) => prev.filter((i) => i.id !== id));
            setEditingItem(null);
            showToast("Tétel törölve");
          }}
        />
      )}

      {allocating && (
        <AllocationModal
          item={allocating.item}
          allocation={allocating.allocation}
          holderSuggestions={holderSuggestions}
          onClose={() => setAllocating(null)}
          onSaved={(item, message) => {
            replaceItem(item);
            setAllocating(null);
            showToast(message);
          }}
        />
      )}
    </div>
  );
}
