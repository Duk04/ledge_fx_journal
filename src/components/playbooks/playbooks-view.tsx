"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Archive, ArchiveRestore, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  EmptyState,
  Field,
  FieldError,
  FieldLabel,
  Input,
  NumberInput,
  Panel,
  PanelBody,
  PanelHeader,
  Td,
  Textarea,
  Th,
  useToast,
} from "@/components/ui";
import { DisciplineBar } from "@/components/discipline/discipline";
import { cn } from "@/lib/cn";
import { formatMoney, formatPercent, formatR } from "@/lib/metrics/formatters";
import { createPlaybook, deletePlaybook, setPlaybookArchived, updatePlaybook } from "@/lib/actions/playbooks";
import type { PlaybookView } from "@/lib/queries/playbooks";

export function PlaybooksView({ playbooks, currency }: { playbooks: PlaybookView[]; currency: string }) {
  const t = useTranslations("playbooks");
  const [editing, setEditing] = React.useState<PlaybookView | "new" | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> {t("newPlaybook")}
        </Button>
      </div>

      <OverallDiscipline playbooks={playbooks} />

      {playbooks.length === 0 ? (
        <Panel>
          <PanelBody>
            <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />
          </PanelBody>
        </Panel>
      ) : (
        playbooks.map((p) => <PlaybookCard key={p.id} playbook={p} currency={currency} onEdit={() => setEditing(p)} />)
      )}

      {editing ? (
        <PlaybookDialog playbook={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

/**
 * The average discipline score over the active strategies' ticked trades,
 * each trade counting once (not each strategy). Archived strategies are left
 * out: they are the ones you stopped trading, and their history in the
 * headline would hide how you are doing now. Their trades still show their
 * own bars in the trade list.
 */
function OverallDiscipline({ playbooks }: { playbooks: PlaybookView[] }) {
  const t = useTranslations("discipline");
  const active = playbooks.filter((p) => !p.isArchived && p.rules.length > 0);
  if (active.length === 0) return null;
  const trades = active.reduce((acc, p) => acc + p.score.trades, 0);
  const sum = active.reduce((acc, p) => acc + (p.score.average ?? 0) * p.score.trades, 0);
  return (
    <Panel>
      <PanelHeader title={t("overall")} />
      <PanelBody>
        <ScoreBar score={{ average: trades ? Math.round(sum / trades) : null, trades }} className="w-48" />
      </PanelBody>
    </Panel>
  );
}

/**
 * An average discipline score as a bar.
 *
 * Always the neutral tone. Over a whole history some broken rule is almost
 * certain, so a verdict colour would paint every average amber for good and
 * stop saying anything. The length carries the level; the verdict colour
 * belongs to single trades.
 */
function ScoreBar({ score, className }: { score: PlaybookView["score"]; className?: string }) {
  const t = useTranslations("discipline");
  if (score.average === null) {
    return <DisciplineBar filled={0} total={0} tone="neutral" text={t("noAnswers")} className={className} />;
  }
  return (
    <DisciplineBar
      filled={score.average}
      total={100}
      tone="neutral"
      text={t("average", { score: String(score.average), trades: score.trades })}
      className={className}
    />
  );
}

function PlaybookCard({
  playbook: p,
  currency,
  onEdit,
}: {
  playbook: PlaybookView;
  currency: string;
  onEdit: () => void;
}) {
  const t = useTranslations("playbooks.card");
  const tD = useTranslations("discipline");
  const router = useRouter();
  const { toast } = useToast();
  const money = (n: number) => formatMoney(n, currency);
  const pct = (n: number | null) => (n === null ? "—" : formatPercent(n));
  const r = (n: number | null) => (n === null ? "—" : formatR(n));

  const [confirmDelete, setConfirmDelete] = React.useState(false);

  async function toggleArchive() {
    const res = await setPlaybookArchived(p.id, !p.isArchived);
    if (!res.ok) toast({ title: t("updateFailed"), description: res.formError, tone: "loss" });
    router.refresh();
  }

  const groups = [
    { label: t("groupAll"), s: p.all },
    { label: t("groupByTheBook"), s: p.byTheBook },
    { label: t("groupBrokeARule"), s: p.brokeARule },
  ];

  return (
    <Panel className={cn(p.isArchived && "opacity-70")}>
      <PanelHeader
        title={p.name}
        caption={p.isArchived ? t("archived") : undefined}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={onEdit}>
              <Pencil aria-hidden /> {t("edit")}
            </Button>
            <Button variant="ghost" size="sm" onClick={toggleArchive}>
              {p.isArchived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
              {p.isArchived ? t("restore") : t("archive")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 aria-hidden /> {t("delete")}
            </Button>
          </>
        }
      />
      <div className="grid lg:grid-cols-2">
        <PanelBody className="flex flex-col gap-2">
          {p.rules.length ? <ScoreBar score={p.score} className="w-32" /> : null}
          {p.description ? <p className="text-sm text-ink-2">{p.description}</p> : null}
          {p.rules.length ? (
            <ol className="flex flex-col gap-1.5">
              {p.rules.map((rule, i) => (
                <li key={rule.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span>
                    <span className="mono mr-2 text-ink-3">{i + 1}.</span>
                    {rule.text}
                  </span>
                  <span className="mono shrink-0 text-xs text-ink-3">
                    {tD("points", { points: String(rule.points) })} ·{" "}
                    {rule.answered ? `${rule.followed}/${rule.answered}` : "—"}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-ink-3">{t("noRules")}</p>
          )}
        </PanelBody>
        <div className="border-t border-line lg:border-t-0 lg:border-l">
          <DataTable>
            <thead>
              <tr>
                <Th aria-label={t("group")} />
                <Th numeric>{t("trades")}</Th>
                <Th numeric>{t("netPnl")}</Th>
                <Th numeric>{t("winRate")}</Th>
                <Th numeric>{t("expectancy")}</Th>
              </tr>
            </thead>
            <tbody>
              {groups.map(({ label, s }) => (
                <tr key={label}>
                  <Td className="text-xs">{label}</Td>
                  <Td numeric className="mono text-xs">
                    {s.closedCount}
                  </Td>
                  <Td numeric className={cn("mono text-xs", s.netPnl > 0 ? "val-pos" : s.netPnl < 0 ? "val-neg" : "")}>
                    {money(s.netPnl)}
                  </Td>
                  <Td numeric className="mono text-xs">
                    {pct(s.winRate)}
                  </Td>
                  <Td numeric className="mono text-xs">
                    {r(s.expectancyR)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {p.byTheBook.closedCount && p.brokeARule.closedCount ? (
            <p className="px-3 py-2 text-2xs text-ink-3">
              {(p.byTheBook.expectancyR ?? 0) > (p.brokeARule.expectancyR ?? 0) ? (
                <Badge tone="profit">{t("rulesPay")}</Badge>
              ) : (
                <Badge tone="warn">{t("rulesNotPaying")}</Badge>
              )}
            </p>
          ) : null}
        </div>
      </div>
      {confirmDelete ? <DeleteDialog playbook={p} onClose={() => setConfirmDelete(false)} /> : null}
    </Panel>
  );
}

/**
 * Asks before deleting, and says what goes: the rules and every trade's
 * answers to them. The trades stay. Archive is offered as the way to keep
 * the history, because delete cannot be undone.
 */
function DeleteDialog({ playbook, onClose }: { playbook: PlaybookView; onClose: () => void }) {
  const t = useTranslations("playbooks.card");
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = React.useState(false);

  async function confirm() {
    setPending(true);
    const res = await deletePlaybook(playbook.id);
    setPending(false);
    if (!res.ok) {
      toast({ title: t("deleteFailed"), description: res.formError, tone: "loss" });
      return;
    }
    toast({ title: t("deleted", { name: playbook.name }) });
    onClose();
    router.refresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader title={t("deleteTitle", { name: playbook.name })} />
        <DialogBody>
          <p className="text-sm text-ink-2">{t("deleteBody")}</p>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="button" variant="danger" disabled={pending} onClick={confirm}>
            <Trash2 aria-hidden /> {t("deleteConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PlaybookDialog({ playbook, onClose }: { playbook: PlaybookView | null; onClose: () => void }) {
  const t = useTranslations("playbooks.dialog");
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = React.useState(playbook?.name ?? "");
  const [description, setDescription] = React.useState(playbook?.description ?? "");
  // Points are kept as typed (a string) so an emptied field stays empty
  // while editing; the action validates them as whole numbers 1–100.
  const [rules, setRules] = React.useState<{ key: string; text: string; points: string }[]>(() =>
    playbook?.rules.length
      ? playbook.rules.map((r) => ({ key: r.id, text: r.text, points: String(r.points) }))
      : [{ key: crypto.randomUUID(), text: "", points: "10" }],
  );
  const setRule = (key: string, patch: Partial<{ text: string; points: string }>) =>
    setRules((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [pending, setPending] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const input = {
      name,
      description,
      rules: rules.filter((r) => r.text.trim()).map((r) => ({ text: r.text, points: Number(r.points) })),
    };
    const res = playbook ? await updatePlaybook(playbook.id, input) : await createPlaybook(input);
    setPending(false);
    if (!res.ok) {
      setErrors(res.fieldErrors ?? {});
      if (res.formError) toast({ title: t("saveFailed"), description: res.formError, tone: "loss" });
      return;
    }
    toast({ title: playbook ? t("saved") : t("created") });
    onClose();
    router.refresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader title={playbook ? t("editTitle") : t("newTitle")} />
          <DialogBody className="flex flex-col gap-3">
            <Field>
              <FieldLabel>{t("name")}</FieldLabel>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("namePlaceholder")} />
              <FieldError>{errors.name?.[0]}</FieldError>
            </Field>
            <Field>
              <FieldLabel optional>{t("description")}</FieldLabel>
              <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <div role="group" aria-labelledby="playbook-rules-label" className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span id="playbook-rules-label" className="text-xs font-medium text-ink-2">
                  {t("rules")}
                </span>
                <span className="mr-9 text-xs font-medium text-ink-2">{t("pointsHeader")}</span>
              </div>
              {rules.map((r, i) => (
                <div key={r.key} className="flex items-center gap-2">
                  <Input
                    aria-label={t("rule", { n: String(i + 1) })}
                    value={r.text}
                    onChange={(e) => setRule(r.key, { text: e.target.value })}
                    className="flex-1"
                  />
                  <NumberInput
                    aria-label={t("rulePoints", { n: String(i + 1) })}
                    inputMode="numeric"
                    value={r.points}
                    onChange={(e) => setRule(r.key, { points: e.target.value })}
                    className="w-20"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={t("removeRule", { n: String(i + 1) })}
                    onClick={() => setRules((all) => all.filter((o) => o.key !== r.key))}
                  >
                    <X aria-hidden />
                  </Button>
                </div>
              ))}
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setRules((all) => [...all, { key: crypto.randomUUID(), text: "", points: "10" }])}
                >
                  <Plus aria-hidden /> {t("addRule")}
                </Button>
              </div>
              <p className="text-xs text-ink-3">{t("rulesHint")}</p>
              {errors.rules?.[0] ? <p className="text-xs text-loss">{errors.rules[0]}</p> : null}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? t("saving") : playbook ? t("save") : t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
