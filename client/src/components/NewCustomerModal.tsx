import { FormEvent, useRef, useState } from "react";
import type { Customer, Stage, TeamMember } from "../types";
import { useStages } from "../utils/stages";
import { api } from "../api/client";
import { StagePicker } from "./StagePicker";
import { AssigneePicker } from "./AssigneePicker";
import { useClickOutside } from "../hooks/useClickOutside";
import { useEscapeToClose } from "../hooks/useEscapeToClose";
import { useUnsavedGuard } from "../hooks/useUnsavedGuard";

export function NewCustomerModal({
  members,
  onClose,
  onCreated,
}: {
  /** Set only while the "Felelős" setting is on; hides the picker otherwise. */
  members?: TeamMember[];
  onClose: () => void;
  onCreated: (c: Customer) => void;
}) {
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [name, setName] = useState("");
  const [business, setBusiness] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // An accidental outside click / Escape must not throw away typed text.
  const { guard, confirming, dialog: unsavedDialog } = useUnsavedGuard(
    !submitting &&
      [name, business, phone, email, note].some((v) => v.trim() !== "")
  );
  const requestClose = () => guard(onClose);
  useEscapeToClose(confirming ? () => {} : requestClose);
  const formRef = useRef<HTMLFormElement>(null);
  useClickOutside(formRef, requestClose);
  const { customerStages: STAGES } = useStages();
  const [pickedStage, setStage] = useState<Stage | null>(null);
  // Until one is picked, new customers land in the first column.
  const stage: Stage = pickedStage ?? STAGES[0]?.key ?? "potential";
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() && !business.trim()) {
      setError("A név vagy az üzlet megadása kötelező.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const data = await api<{ customer: Customer }>("/api/customers", {
        method: "POST",
        body: {
          name: name.trim() || null,
          business: business.trim() || null,
          phone: phone.trim() || null,
          email: email.trim() || null,
          note: note.trim() || null,
          stage,
          ...(members ? { assignee_id: assigneeId ? Number(assigneeId) : null } : {}),
        },
      });
      onCreated(data.customer);
    } catch {
      setError("Nem sikerült létrehozni az ügyfelet.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-30 bg-night/25 animate-fade-in" />
      <div className="fixed inset-0 z-40 flex items-center justify-center px-4 py-6">
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="max-h-full w-full max-w-md animate-rise-in overflow-y-auto rounded-2xl border border-ink-100 bg-surface p-6 shadow-panel"
        >
          <h2 className="mb-4 font-display text-xl font-medium text-ink-950">
            Új ügyfél
          </h2>

          <div className="mb-3.5">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Név
            </label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100"
              placeholder="Ügyfél neve"
            />
          </div>

          <div className="mb-3.5">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Üzlet
            </label>
            <input
              value={business}
              onChange={(e) => setBusiness(e.target.value)}
              className="w-full rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100"
              placeholder="Cég / üzlet neve"
            />
            <p className="mt-1 text-[11px] text-ink-500">
              A név vagy az üzlet megadása kötelező.
            </p>
          </div>

          <div className="mb-3.5 grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
                Telefonszám
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
                Email
              </label>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100"
              />
            </div>
          </div>

          <div className="mb-3.5">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Jegyzet
            </label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              className="w-full resize-none rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100"
            />
          </div>

          {members && (
            <div className="mb-3.5">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
                Felelős
              </label>
              <AssigneePicker members={members} value={assigneeId} onChange={setAssigneeId} />
            </div>
          )}

          <div className="mb-5">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Fázis
            </label>
            <StagePicker
              stages={STAGES}
              value={stage}
              onChange={setStage}
              idleBackground="ink-50"
            />
          </div>

          {error && (
            <div className="mb-4 rounded-lg bg-scale-1/10 px-3 py-2 text-sm text-scale-1">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-ink-500 transition hover:text-ink-900"
            >
              Mégse
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-night px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600 disabled:opacity-60"
            >
              {submitting ? "Létrehozás…" : "Létrehozás"}
            </button>
          </div>
        </form>
      </div>
      {unsavedDialog}
    </>
  );
}
