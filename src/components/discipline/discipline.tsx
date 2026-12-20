import { cn } from "@/lib/cn";
import type { DisciplineTone } from "@/lib/playbook-stats";

const FILL: Record<DisciplineTone, string> = {
  profit: "bg-profit",
  warn: "bg-warn",
  loss: "bg-loss",
  neutral: "bg-ink-3",
};

const TEXT: Record<DisciplineTone, string> = {
  profit: "text-ink-3",
  warn: "text-warn",
  loss: "text-loss",
  neutral: "text-ink-3",
};

/**
 * A discipline score as a bar plus its text: `filled` of `total` (a trade's
 * score out of 100, or an average). The tone comes from `disciplineTone` and
 * carries the verdict; the text names what was broken and what was not
 * checked, so the verdict never rests on colour alone (docs/PLAYBOOKS.md).
 *
 * No hooks and no "use client": the trade list's Days view (a server
 * component) and the checklist and Discipline pages (client components) all
 * draw it, so the caller passes the translated text. That text is also what
 * a screen reader gets — the bar itself is decoration.
 */
export function DisciplineBar({
  filled,
  total,
  tone,
  text,
  className,
}: {
  filled: number;
  total: number;
  tone: DisciplineTone;
  text: string;
  className?: string;
}) {
  const pct = total > 0 ? Math.min(100, (filled / total) * 100) : 0;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className={cn("h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-line", className)} aria-hidden>
        <div className={cn("h-full rounded-full", FILL[tone])} style={{ width: `${pct}%` }} />
      </div>
      <span className={cn("mono shrink-0 text-xs", TEXT[tone])}>{text}</span>
    </div>
  );
}
