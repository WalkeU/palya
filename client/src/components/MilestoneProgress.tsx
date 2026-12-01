import type { Customer } from "../types";
import { useStages } from "../utils/stages";

/**
 * Card footer for a customer whose current stage has steps ("Lépések"):
 * one segment per step (filled when ticked) plus the next open step.
 * Renders nothing for stages without steps.
 */
export function MilestoneProgress({ customer }: { customer: Customer }) {
  const { customerStages, customerMilestones } = useStages();
  const steps = customerMilestones[customer.stage] ?? [];
  if (steps.length === 0) return null;

  const accent = customerStages.find((s) => s.key === customer.stage)?.accent ?? "#3a8a74";
  const done = new Set(customer.milestones_done);
  const doneCount = steps.filter((m) => done.has(m.key)).length;
  const next = steps.find((m) => !done.has(m.key));

  return (
    <div
      className="mt-2.5"
      aria-label={`Lépések: ${doneCount} / ${steps.length} kész`}
    >
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1">
          {steps.map((m) => (
            <span
              key={m.key}
              title={`${m.label}${done.has(m.key) ? " (kész)" : ""}`}
              className="h-1.5 flex-1 rounded-full"
              style={{
                backgroundColor: done.has(m.key) ? accent : "rgb(var(--ink-100))",
              }}
            />
          ))}
        </div>
        <span className="shrink-0 text-[11px] font-medium tabular-nums text-ink-500">
          {doneCount}/{steps.length}
        </span>
      </div>
      <p className="mt-1 truncate text-[11px] text-ink-500">
        {next ? (
          <>
            Következő: <span className="font-medium text-ink-700">{next.label}</span>
          </>
        ) : (
          <span className="font-medium" style={{ color: accent }}>
            Minden lépés kész
          </span>
        )}
      </p>
    </div>
  );
}
