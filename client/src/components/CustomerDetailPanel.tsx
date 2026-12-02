import { FormEvent, useEffect, useRef, useState } from "react";
import type {
  AppSettings,
  ClosedReason,
  Comment,
  Customer,
  CustomerMilestone,
  Stage,
  TeamMember,
} from "../types";
import { CLOSED_REASONS } from "../types";
import { useStages } from "../utils/stages";
import { api } from "../api/client";
import { StagePicker } from "./StagePicker";
import { ScalePicker } from "./ScalePicker";
import { CommentList } from "./CommentList";
import { AssigneePicker } from "./AssigneePicker";
import { useToast } from "../context/ToastContext";

function formatShortDate(sqlDateTime: string): string {
  return new Date(sqlDateTime.replace(" ", "T") + "Z").toLocaleDateString("hu-HU", {
    month: "short",
    day: "numeric",
  });
}
import { useClickOutside } from "../hooks/useClickOutside";
import { useEscapeToClose } from "../hooks/useEscapeToClose";
import { useUnsavedGuard } from "../hooks/useUnsavedGuard";

export function CustomerDetailPanel({
  customer,
  primaryField,
  members,
  onClose,
  onUpdated,
  onDeleted,
}: {
  customer: Customer;
  primaryField: AppSettings["customerPrimaryField"];
  /** Set only while the "Felelős" setting is on; hides the picker otherwise. */
  members?: TeamMember[];
  onClose: () => void;
  onUpdated: (c: Customer) => void;
  onDeleted: (id: number) => void;
}) {
  const { customerStages: STAGES, customerMilestones } = useStages();
  const { showToast } = useToast();
  const [milestonesDone, setMilestonesDone] = useState<string[]>(customer.milestones_done);
  const [milestoneInfo, setMilestoneInfo] = useState<CustomerMilestone[]>([]);
  const [form, setForm] = useState({
    name: customer.name || "",
    business: customer.business || "",
    phone: customer.phone || "",
    email: customer.email || "",
    note: customer.note || "",
  });
  const [stage, setStage] = useState<Stage>(customer.stage);
  const [priority, setPriority] = useState<number | null>(customer.priority);
  const [motivation, setMotivation] = useState<number | null>(customer.motivation);
  const [assigneeId, setAssigneeId] = useState<string>(
    customer.assignee_id ? String(customer.assignee_id) : ""
  );
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [headerError, setHeaderError] = useState<string | null>(null);

  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  // Fields save on blur; only a typed-but-unsent comment can be lost.
  const { guard, confirming, dialog: unsavedDialog } = useUnsavedGuard(
    newComment.trim() !== ""
  );
  const requestClose = () => guard(onClose);
  useEscapeToClose(confirming ? () => {} : requestClose);
  const panelRef = useRef<HTMLElement>(null);
  useClickOutside(panelRef, requestClose);

  useEffect(() => {
    setForm({
      name: customer.name || "",
      business: customer.business || "",
      phone: customer.phone || "",
      email: customer.email || "",
      note: customer.note || "",
    });
    setStage(customer.stage);
    setPriority(customer.priority);
    setMotivation(customer.motivation);
    setAssigneeId(customer.assignee_id ? String(customer.assignee_id) : "");
    setMilestonesDone(customer.milestones_done);
  }, [customer.id]);

  useEffect(() => {
    api<{ milestones: CustomerMilestone[] }>(`/api/customers/${customer.id}/milestones`)
      .then((d) => setMilestoneInfo(d.milestones))
      .catch(() => {});
  }, [customer.id]);

  // Optimistic tick; rolled back if the server says no.
  async function toggleMilestone(key: string) {
    const wasDone = milestonesDone.includes(key);
    const prev = milestonesDone;
    setMilestonesDone(wasDone ? prev.filter((k) => k !== key) : [...prev, key]);
    try {
      const data = await api<{ customer: Customer; milestones: CustomerMilestone[] }>(
        `/api/customers/${customer.id}/milestones/${encodeURIComponent(key)}`,
        { method: "PUT", body: { done: !wasDone } }
      );
      setMilestonesDone(data.customer.milestones_done);
      setMilestoneInfo(data.milestones);
      onUpdated(data.customer);
    } catch {
      setMilestonesDone(prev);
      showToast("Nem sikerült menteni a lépést.", "error");
    }
  }

  const stageSteps = customerMilestones[stage] ?? [];
  const stageAccent = STAGES.find((s) => s.key === stage)?.accent ?? "#3a8a74";
  const doneSet = new Set(milestonesDone);
  const stageDoneCount = stageSteps.filter((m) => doneSet.has(m.key)).length;
  const otherStagesDone = Object.entries(customerMilestones)
    .filter(([k]) => k !== stage)
    .flatMap(([, l]) => l)
    .filter((m) => doneSet.has(m.key)).length;

  useEffect(() => {
    api<{ comments: Comment[] }>(`/api/customers/${customer.id}/comments`).then((d) =>
      setComments(d.comments)
    );
  }, [customer.id]);

  async function persist(patch: Record<string, unknown>) {
    setSaving(true);
    try {
      const data = await api<{ customer: Customer }>(
        `/api/customers/${customer.id}`,
        { method: "PATCH", body: patch }
      );
      onUpdated(data.customer);
      setSavedAt(Date.now());
    } finally {
      setSaving(false);
    }
  }

  function handleFieldBlur() {
    const nextName = form.name.trim();
    const nextBusiness = form.business.trim();
    if (!nextName && !nextBusiness) {
      setHeaderError("A név vagy az üzlet megadása kötelező.");
      return;
    }
    setHeaderError(null);
    persist({
      name: nextName || null,
      business: nextBusiness || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      note: form.note.trim() || null,
    });
  }

  function handleStageChange(next: Stage) {
    setStage(next);
    persist({ stage: next });
  }

  function handleClosedReasonChange(reason: ClosedReason | null) {
    persist({ closed_reason: reason });
  }

  async function handleSubmitComment(e: FormEvent) {
    e.preventDefault();
    if (!newComment.trim()) return;
    setPostingComment(true);
    try {
      const data = await api<{ comment: Comment }>(
        `/api/customers/${customer.id}/comments`,
        { method: "POST", body: { text: newComment.trim() } }
      );
      setComments((prev) => [...prev, data.comment]);
      onUpdated({ ...customer, comment_count: comments.length + 1 });
      setNewComment("");
    } finally {
      setPostingComment(false);
    }
  }

  async function handleDelete() {
    const label = customer.name || customer.business || "az ügyfelet";
    if (!window.confirm(`Biztosan törlöd "${label}" ügyfelet?`)) return;
    await api(`/api/customers/${customer.id}`, { method: "DELETE" });
    onDeleted(customer.id);
  }

  return (
    <>
      <div className="fixed inset-0 z-30 bg-night/20 animate-fade-in" />
      <aside
        ref={panelRef}
        className="fixed right-0 top-0 z-40 flex h-full w-full max-w-md animate-panel-in flex-col border-l border-ink-100 bg-ink-50 shadow-panel"
      >
        <div className="flex items-center justify-between border-b border-ink-100 bg-surface px-5 py-4">
          <div className="min-w-0 flex-1">
            {[
              {
                key: "name",
                value: form.name,
                onChange: (v: string) => setForm((f) => ({ ...f, name: v })),
                placeholder: "Név",
              },
              {
                key: "business",
                value: form.business,
                onChange: (v: string) => setForm((f) => ({ ...f, business: v })),
                placeholder: "Üzlet",
              },
            ]
              .sort((a, b) =>
                a.key === primaryField ? -1 : b.key === primaryField ? 1 : 0
              )
              .map((field, idx) => (
                <input
                  key={field.key}
                  value={field.value}
                  onChange={(e) => field.onChange(e.target.value)}
                  onBlur={handleFieldBlur}
                  placeholder={field.placeholder}
                  className={
                    idx === 0
                      ? "w-full rounded-md border border-transparent bg-transparent text-lg font-semibold text-ink-950 outline-none transition hover:border-ink-100 focus:border-brand-400 focus:bg-ink-50 focus:px-2 focus:py-1"
                      : "w-full rounded-md border border-transparent bg-transparent text-sm text-ink-500 outline-none transition hover:border-ink-100 focus:border-brand-400 focus:bg-ink-50 focus:px-2 focus:py-0.5"
                  }
                />
              ))}
            <p className="mt-0.5 text-xs text-ink-500">
              {headerError ? (
                <span className="text-scale-1">{headerError}</span>
              ) : saving ? (
                "Mentés…"
              ) : savedAt ? (
                "Elmentve"
              ) : (
                " "
              )}
            </p>
          </div>
          <button
            onClick={requestClose}
            className="rounded-full p-1.5 text-ink-500 transition hover:bg-ink-100 hover:text-ink-900"
            aria-label="Bezárás"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {customer.closed_reason && (
            <div
              className="mb-5 flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5"
              style={{
                borderColor:
                  CLOSED_REASONS.find((r) => r.key === customer.closed_reason)?.accent,
                backgroundColor: `${
                  CLOSED_REASONS.find((r) => r.key === customer.closed_reason)?.accent
                }14`,
              }}
            >
              <span
                className="text-sm font-medium"
                style={{
                  color: CLOSED_REASONS.find((r) => r.key === customer.closed_reason)
                    ?.accent,
                }}
              >
                {CLOSED_REASONS.find((r) => r.key === customer.closed_reason)?.label}
              </span>
              <button
                onClick={() => handleClosedReasonChange(null)}
                className="shrink-0 rounded-md bg-surface px-2.5 py-1 text-xs font-medium text-ink-700 shadow-sm transition hover:text-ink-950"
              >
                Visszaállítás aktívvá
              </button>
            </div>
          )}

          <section className="mb-5">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Fázis
            </span>
            <StagePicker
              stages={STAGES}
              value={stage}
              onChange={handleStageChange}
              idleBackground="surface"
            />
          </section>

          {stageSteps.length > 0 && (
            <section className="mb-5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                  Lépések
                </span>
                <span className="text-xs font-medium tabular-nums text-ink-500">
                  {stageDoneCount}/{stageSteps.length}
                </span>
              </div>
              <div className="divide-y divide-ink-100 overflow-hidden rounded-lg border border-ink-100 bg-surface">
                {stageSteps.map((m) => {
                  const isDone = doneSet.has(m.key);
                  const info = milestoneInfo.find((x) => x.milestone_key === m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      role="checkbox"
                      aria-checked={isDone}
                      onClick={() => toggleMilestone(m.key)}
                      className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm outline-none transition hover:bg-ink-50 focus-visible:bg-ink-50"
                    >
                      <span
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded border transition"
                        style={{
                          borderColor: isDone ? stageAccent : "rgb(var(--ink-300))",
                          backgroundColor: isDone ? stageAccent : "transparent",
                        }}
                      >
                        {isDone && (
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path
                              d="M5 12l5 5L20 7"
                              stroke="white"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </span>
                      <span className={`min-w-0 flex-1 truncate ${isDone ? "text-ink-500" : "text-ink-900"}`}>
                        {m.label}
                      </span>
                      {isDone && info && (
                        <span className="shrink-0 text-[11px] text-ink-500">
                          {(info.done_by_nickname || info.done_by_email || "Ismeretlen") +
                            " · " +
                            formatShortDate(info.done_at)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {otherStagesDone > 0 && (
                <p className="mt-1.5 text-[11px] text-ink-500">
                  Más fázisokból: {otherStagesDone} lépés kész
                </p>
              )}
            </section>
          )}

          {members && (
            <section className="mb-5">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
                Felelős
              </label>
              <AssigneePicker
                members={members}
                value={assigneeId}
                onChange={(v) => {
                  setAssigneeId(v);
                  persist({ assignee_id: v ? Number(v) : null });
                }}
              />
            </section>
          )}

          {stage === "potential" && (
            <section className="mb-5">
              <ScalePicker
                label="Priorizálás"
                value={priority}
                onChange={(v) => {
                  setPriority(v);
                  persist({ priority: v });
                }}
              />
            </section>
          )}

          {stage === "discussion" && (
            <section className="mb-5">
              <ScalePicker
                label="Motiváció"
                value={motivation}
                onChange={(v) => {
                  setMotivation(v);
                  persist({ motivation: v });
                }}
              />
            </section>
          )}

          <section className="mb-5 space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
                Telefonszám
              </label>
              <input
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                onBlur={handleFieldBlur}
                placeholder="Nincs megadva"
                className="w-full rounded-lg border border-ink-100 bg-surface px-3 py-2 text-sm text-ink-900 outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
                Email
              </label>
              <input
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                onBlur={handleFieldBlur}
                placeholder="Nincs megadva"
                className="w-full rounded-lg border border-ink-100 bg-surface px-3 py-2 text-sm text-ink-900 outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
                Jegyzet
              </label>
              <textarea
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                onBlur={handleFieldBlur}
                rows={3}
                placeholder="Bármilyen egyéb adat…"
                className="w-full resize-none rounded-lg border border-ink-100 bg-surface px-3 py-2 text-sm text-ink-900 outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
            </div>
          </section>

          <section>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Kommentek
            </span>
            <CommentList comments={comments} />
            <form onSubmit={handleSubmitComment} className="mt-3 flex items-center gap-2">
              <input
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Új komment…"
                className="flex-1 rounded-lg border border-ink-100 bg-surface px-3 py-2 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
              <button
                type="submit"
                disabled={postingComment || !newComment.trim()}
                aria-label="Küldés"
                title="Küldés"
                className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg bg-night text-white transition hover:bg-brand-600 disabled:opacity-50"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M4 12h16M13 5l7 7-7 7"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </form>
          </section>
        </div>

        <div className="border-t border-ink-100 bg-surface px-5 py-3">
          <div className="flex items-center justify-between gap-2">
            {!customer.closed_reason ? (
              <div className="flex gap-1.5">
                {CLOSED_REASONS.map((r) => (
                  <button
                    key={r.key}
                    onClick={() => handleClosedReasonChange(r.key)}
                    className="rounded-md border border-ink-100 px-2.5 py-1 text-xs font-medium text-ink-500 transition hover:border-ink-300 hover:text-ink-900"
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            ) : (
              <span />
            )}
            <button
              onClick={handleDelete}
              className="shrink-0 text-xs font-medium text-ink-500 transition hover:text-scale-1"
            >
              Ügyfél törlése
            </button>
          </div>
        </div>
      </aside>

      {unsavedDialog}
    </>
  );
}
