"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Panel,
  PanelBody,
  PanelHeader,
  Segmented,
  SegmentedItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useToast,
} from "@/components/ui";
import { DisciplineBar } from "@/components/discipline/discipline";
import { setRuleCheck, setTradePlaybook } from "@/lib/actions/playbooks";
import { disciplineTone, tradeDiscipline } from "@/lib/playbook-stats";
import type { TradeDetail } from "@/lib/queries/trades";

const NONE = "__none__";

/**
 * Which setup this trade was, and whether it followed that setup's rules.
 * Unanswered is its own state — "didn't record" is not "didn't follow" — and
 * the score above the rules deducts nothing for it, only says how many.
 */
export function ChecklistPanel({
  accountId,
  tradeId,
  playbook,
  options,
}: {
  accountId: string;
  tradeId: string;
  playbook: TradeDetail["playbook"];
  options: { id: string; name: string }[];
}) {
  const t = useTranslations("trades.detail.checklist");
  const tD = useTranslations("discipline");
  const router = useRouter();
  const { toast } = useToast();
  const [pending, startTransition] = React.useTransition();

  const run = (fn: () => Promise<{ ok: boolean; formError?: string }>) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast({ title: t("saveFailed"), description: res.formError, tone: "loss" });
      else router.refresh();
    });

  const d = playbook
    ? tradeDiscipline(
        playbook.rules,
        playbook.rules.flatMap((r) => (r.followed === null ? [] : [{ ruleId: r.id, followed: r.followed }])),
      )
    : null;

  return (
    <Panel>
      <PanelHeader title={t("title")} />
      <PanelBody className="flex flex-col gap-3">
        {/* In the body, not the header: the score's text ("70 pts · −30
            broke · 1 not checked") is long enough to squeeze the title. */}
        {d ? (
          <DisciplineBar
            filled={d.score}
            total={100}
            tone={disciplineTone(d)}
            text={tD("score", { score: String(d.score), lost: d.lostPoints, unanswered: d.unanswered })}
            className="w-24"
          />
        ) : null}
        {options.length === 0 && !playbook ? (
          <p className="text-xs text-ink-3">
            {t.rich("noPlaybooks", {
              link: (c) => (
                <Link href="/playbooks" className="text-brand hover:underline">
                  {c}
                </Link>
              ),
            })}
          </p>
        ) : (
          <Select
            value={playbook?.id ?? NONE}
            disabled={pending}
            onValueChange={(v) => run(() => setTradePlaybook(accountId, tradeId, v === NONE ? null : v))}
          >
            <SelectTrigger aria-label={t("selectLabel")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{t("none")}</SelectItem>
              {playbook && !options.some((o) => o.id === playbook.id) ? (
                <SelectItem value={playbook.id}>{playbook.name}</SelectItem>
              ) : null}
              {options.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {playbook?.rules.map((rule) => (
          <div key={rule.id} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="text-sm text-ink" id={`rule-${rule.id}`}>
                {rule.text}
              </span>
              <span className="mono shrink-0 text-xs text-ink-3">{tD("points", { points: String(rule.points) })}</span>
            </span>
            <Segmented
              aria-labelledby={`rule-${rule.id}`}
              value={rule.followed === null ? "" : rule.followed ? "yes" : "no"}
              onValueChange={(v) => run(() => setRuleCheck(accountId, tradeId, rule.id, v === "" ? null : v === "yes"))}
            >
              <SegmentedItem value="yes">{t("followed")}</SegmentedItem>
              <SegmentedItem value="no">{t("broke")}</SegmentedItem>
            </Segmented>
          </div>
        ))}
        {playbook && playbook.rules.length === 0 ? <p className="text-xs text-ink-3">{t("noRules")}</p> : null}
      </PanelBody>
    </Panel>
  );
}
