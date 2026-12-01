import { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { AppSettings, ClosedReason, Customer, Stage, TeamMember } from "../types";
import { CLOSED_REASONS } from "../types";
import { useStages } from "../utils/stages";
import { api } from "../api/client";
import { TopBar } from "../components/TopBar";
import { KanbanColumn } from "../components/KanbanColumn";
import { CustomerCard } from "../components/CustomerCard";
import { CustomerDetailPanel } from "../components/CustomerDetailPanel";
import { NewCustomerModal } from "../components/NewCustomerModal";
import { PeopleFilterBar, type PersonFilter } from "../components/PeopleFilterBar";

type Tab = "board" | "closed";

export default function Board() {
  const { customerStages: STAGES } = useStages();
  const STAGE_KEYS = useMemo(() => new Set(STAGES.map((s) => s.key)), [STAGES]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("board");
  const [activeId, setActiveId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [creating, setCreating] = useState(false);
  const [primaryField, setPrimaryField] = useState<AppSettings["customerPrimaryField"]>("name");
  const [closedReasonFilter, setClosedReasonFilter] = useState<ClosedReason | null>(null);
  // Optional "Felelős" feature (Beállítások > Ügyfelek), off by default.
  const [assigneeEnabled, setAssigneeEnabled] = useState(false);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [selectedPersonId, setSelectedPersonId] = useState<PersonFilter>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  useEffect(() => {
    Promise.all([
      api<{ customers: Customer[] }>("/api/customers"),
      api<AppSettings>("/api/settings"),
      api<{ members: TeamMember[] }>("/api/members"),
    ]).then(([customerData, settingsData, memberData]) => {
      setCustomers(customerData.customers);
      setPrimaryField(settingsData.customerPrimaryField);
      setAssigneeEnabled(settingsData.customerAssigneeEnabled);
      setMembers(memberData.members);
      setLoading(false);
    });
  }, []);

  // The person filter only narrows what is shown; drag-and-drop still
  // reorders against the full `customers` list.
  const personFilter: PersonFilter = assigneeEnabled ? selectedPersonId : null;
  const matchesPerson = (c: Customer) =>
    personFilter === null
      ? true
      : personFilter === "unassigned"
      ? !c.assignee_id
      : c.assignee_id === personFilter;

  const activeCustomers = useMemo(
    () => customers.filter((c) => !c.closed_reason && matchesPerson(c)),
    [customers, personFilter] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const closedCustomers = useMemo(
    () =>
      customers
        .filter((c) => c.closed_reason && matchesPerson(c))
        .sort((a, b) => b.id - a.id),
    [customers, personFilter] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const visibleClosedCustomers = useMemo(
    () =>
      closedReasonFilter
        ? closedCustomers.filter((c) => c.closed_reason === closedReasonFilter)
        : closedCustomers,
    [closedCustomers, closedReasonFilter]
  );

  const columns = useMemo(
    () =>
      STAGES.map((s) => ({
        ...s,
        items: activeCustomers
          .filter((c) => c.stage === s.key)
          .sort((a, b) => a.position - b.position),
      })),
    [activeCustomers, STAGES]
  );

  const activeCustomer = customers.find((c) => c.id === activeId) || null;

  function findContainer(id: number | string): Stage | undefined {
    if (typeof id === "string" && STAGE_KEYS.has(id as Stage)) return id as Stage;
    return customers.find((c) => c.id === id)?.stage;
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveId(event.active.id as number);
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;
    const activeContainer = findContainer(active.id);
    const overContainer = findContainer(over.id);
    if (!activeContainer || !overContainer || activeContainer === overContainer) {
      return;
    }
    setCustomers((prev) =>
      prev.map((c) => (c.id === active.id ? { ...c, stage: overContainer } : c))
    );
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveId(null);
    if (!over) return;

    const container = findContainer(active.id);
    if (!container) return;

    const items = customers
      .filter((c) => c.stage === container)
      .sort((a, b) => a.position - b.position);
    const activeIndex = items.findIndex((c) => c.id === active.id);
    let overIndex = items.findIndex((c) => c.id === over.id);
    if (overIndex === -1) overIndex = items.length - 1;

    const reordered = arrayMove(items, activeIndex, overIndex);
    const orderedIds = reordered.map((c) => c.id);

    setCustomers((prev) => {
      const others = prev.filter((c) => c.stage !== container);
      const updated = reordered.map((c, idx) => ({ ...c, position: idx }));
      return [...others, ...updated];
    });

    const data = await api<{ customers: Customer[] }>("/api/customers/reorder", {
      method: "PATCH",
      body: { stage: container, orderedIds },
    });
    setCustomers(data.customers);
  }

  function handleUpdated(updated: Customer) {
    setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setSelected(updated);
  }

  function handleDeleted(id: number) {
    setCustomers((prev) => prev.filter((c) => c.id !== id));
    setSelected(null);
  }

  return (
    <div className="flex h-screen flex-col">
      <TopBar onNewCustomer={() => setCreating(true)} />

      <div className="border-b border-ink-100 bg-surface px-3 sm:px-6">
        <div className="mx-auto flex max-w-[1400px] gap-1">
          {[
            { key: "board" as Tab, label: "Tábla" },
            {
              key: "closed" as Tab,
              label: `Lezárva${closedCustomers.length ? ` (${closedCustomers.length})` : ""}`,
            },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className="border-b-2 px-3 py-3 text-sm font-medium transition"
              style={{
                borderColor: tab === t.key ? "#3a8a74" : "transparent",
                color: tab === t.key ? "rgb(var(--ink-950))" : "rgb(var(--ink-500))",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {assigneeEnabled && (
        <div className="border-b border-ink-100 bg-ink-50/60 px-3 py-3 sm:px-6">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-5 gap-y-2">
            <PeopleFilterBar
              members={members}
              selectedId={selectedPersonId}
              onSelect={setSelectedPersonId}
            />
          </div>
        </div>
      )}

      <main className="flex-1 overflow-x-auto overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-ink-500">
            Betöltés…
          </div>
        ) : tab === "closed" ? (
          <div className="mx-auto max-w-xl">
            <div className="mb-3.5 flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setClosedReasonFilter(null)}
                className="rounded-full px-3 py-1 text-xs font-medium transition"
                style={{
                  backgroundColor:
                    closedReasonFilter === null ? "rgb(var(--night))" : "rgb(var(--ink-100))",
                  color: closedReasonFilter === null ? "white" : "rgb(var(--ink-700))",
                }}
              >
                Mind
              </button>
              {CLOSED_REASONS.map((r) => {
                const active = closedReasonFilter === r.key;
                return (
                  <button
                    key={r.key}
                    onClick={() => setClosedReasonFilter(active ? null : r.key)}
                    className="rounded-full px-3 py-1 text-xs font-medium transition"
                    style={{
                      backgroundColor: active ? `${r.accent}1a` : "rgb(var(--ink-100))",
                      color: active ? r.accent : "rgb(var(--ink-700))",
                    }}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            {visibleClosedCustomers.length === 0 ? (
              <div className="flex items-center justify-center rounded-2xl border border-dashed border-ink-100 py-12 text-center text-xs text-ink-300">
                Nincs lezárt ügyfél
              </div>
            ) : (
              <DndContext sensors={sensors}>
                <SortableContext
                  items={visibleClosedCustomers.map((c) => c.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="flex flex-col gap-2.5">
                    {visibleClosedCustomers.map((c) => (
                      <div key={c.id} className="relative">
                        <span
                          className="absolute right-3.5 top-3.5 z-10 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            color: CLOSED_REASONS.find((r) => r.key === c.closed_reason)
                              ?.accent,
                            backgroundColor: `${
                              CLOSED_REASONS.find((r) => r.key === c.closed_reason)?.accent
                            }1a`,
                          }}
                        >
                          {CLOSED_REASONS.find((r) => r.key === c.closed_reason)?.label}
                        </span>
                        <CustomerCard
                          customer={c}
                          primaryField={primaryField}
                          hideScale
                          showAssignee={assigneeEnabled}
                          onOpen={() => setSelected(c)}
                        />
                      </div>
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            autoScroll={{ threshold: { x: 0.2, y: 0.25 }, acceleration: 20 }}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            <div className="flex snap-x snap-mandatory gap-4 sm:snap-none sm:gap-5">
              {columns.map((col) => (
                <KanbanColumn
                  key={col.key}
                  stage={col.key}
                  label={col.label}
                  accent={col.accent}
                  customers={col.items}
                  primaryField={primaryField}
                  showAssignee={assigneeEnabled}
                  onOpenCustomer={setSelected}
                />
              ))}
            </div>
            <DragOverlay>
              {activeCustomer && (
                <div className="w-[270px] rotate-2">
                  <CustomerCard
                    customer={activeCustomer}
                    primaryField={primaryField}
                    showAssignee={assigneeEnabled}
                    onOpen={() => {}}
                  />
                </div>
              )}
            </DragOverlay>
          </DndContext>
        )}
      </main>

      {selected && (
        <CustomerDetailPanel
          customer={selected}
          primaryField={primaryField}
          members={assigneeEnabled ? members : undefined}
          onClose={() => setSelected(null)}
          onUpdated={handleUpdated}
          onDeleted={handleDeleted}
        />
      )}

      {creating && (
        <NewCustomerModal
          members={assigneeEnabled ? members : undefined}
          onClose={() => setCreating(false)}
          onCreated={(c) => {
            setCustomers((prev) => [...prev, c]);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}
