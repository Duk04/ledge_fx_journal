/**
 * Per-playbook performance and rule compliance — pure.
 *
 * The number a playbook exists to produce is the last one: how trades that
 * followed EVERY rule did, against trades that broke at least one. If the
 * first group isn't better, either the rules are wrong or they aren't the
 * edge you think they are — both worth knowing.
 *
 *  - compliance = followed checks / answered checks. Unanswered rules are
 *    left out of both: "didn't record it" is not "didn't follow it".
 *  - a trade is "by the book" when every rule of its playbook was answered
 *    and all were followed; "broke a rule" when any answer is no. A trade
 *    with unanswered rules and no "no" is in neither group.
 *  - the discipline score (components/discipline) weighs rules by their
 *    points and deducts only broken ones from 100; unanswered rules are
 *    counted apart, never as broken.
 */
import { summarize } from "@/lib/metrics";
import type { Summary, TradeRow } from "@/lib/metrics/types";

export interface PlaybookTrade {
  row: TradeRow;
  checks: { ruleId: string; followed: boolean }[];
}

export interface PlaybookStats {
  all: Summary;
  byTheBook: Summary;
  brokeARule: Summary;
  /** null when no rule was ever answered. */
  compliance: number | null;
  /** Per rule: how often it was followed, of the times it was answered. */
  rules: { ruleId: string; answered: number; followed: number }[];
}

export function playbookStats(ruleIds: readonly string[], trades: readonly PlaybookTrade[]): PlaybookStats {
  const ruleSet = new Set(ruleIds);
  const perRule = new Map(ruleIds.map((id) => [id, { ruleId: id, answered: 0, followed: 0 }]));
  let answered = 0;
  let followed = 0;
  const byTheBook: TradeRow[] = [];
  const broke: TradeRow[] = [];

  for (const t of trades) {
    const relevant = t.checks.filter((c) => ruleSet.has(c.ruleId));
    for (const c of relevant) {
      answered++;
      const r = perRule.get(c.ruleId)!;
      r.answered++;
      if (c.followed) {
        followed++;
        r.followed++;
      }
    }
    if (relevant.some((c) => !c.followed)) broke.push(t.row);
    else if (ruleIds.length > 0 && relevant.length === ruleIds.length) byTheBook.push(t.row);
  }

  return {
    all: summarize(trades.map((t) => t.row)),
    byTheBook: summarize(byTheBook),
    brokeARule: summarize(broke),
    compliance: answered ? followed / answered : null,
    rules: [...perRule.values()],
  };
}

export interface TradeDiscipline {
  /** 0–100: 100 minus the share of the strategy's points that were broken. */
  score: number;
  totalPoints: number;
  lostPoints: number;
  /** Rules answered either way. */
  answered: number;
  broke: number;
  unanswered: number;
}

export type DisciplineTone = "profit" | "warn" | "loss" | "neutral";

/**
 * One trade's checklist as a score. Each rule carries its own points (the
 * owner's weights: missing a 50-point rule is worse than missing a 10-point
 * one), and the score starts at 100 and loses the share of points that were
 * broken. An unanswered rule deducts nothing — "didn't record it" is not
 * "didn't follow it" — and is counted separately so the bar can say so.
 *
 * Checks for rules the strategy no longer has are ignored: a reworded rule is
 * a new rule (see `diffRules`). Null when the strategy has no rules, so there
 * is no "100" for a checklist that does not exist.
 */
export function tradeDiscipline(
  rules: readonly { id: string; points: number }[],
  checks: readonly { ruleId: string; followed: boolean }[],
): TradeDiscipline | null {
  if (rules.length === 0) return null;
  const answers = new Map(checks.map((c) => [c.ruleId, c.followed]));
  let totalPoints = 0;
  let lostPoints = 0;
  let answered = 0;
  let broke = 0;
  for (const r of rules) {
    totalPoints += r.points;
    const followed = answers.get(r.id);
    if (followed === undefined) continue;
    answered++;
    if (!followed) {
      broke++;
      lostPoints += r.points;
    }
  }
  const score = totalPoints > 0 ? Math.round(100 * (1 - lostPoints / totalPoints)) : 100;
  return { score, totalPoints, lostPoints, answered, broke, unanswered: rules.length - answered };
}

/**
 * The verdict colour of one trade. Any broken rule is at least a warning;
 * losing half the points or more is a loss. Nothing broken earns the profit
 * colour only once every rule is answered — "not ticked yet" is not a verdict.
 */
export function disciplineTone(d: TradeDiscipline): DisciplineTone {
  if (d.broke > 0) return d.score < 50 ? "loss" : "warn";
  return d.unanswered === 0 ? "profit" : "neutral";
}

/**
 * The average score of the trades whose checklist was ticked at all. A trade
 * with nothing answered would score 100 for doing nothing, so it is left out
 * rather than flattering the average.
 */
export function averageScore(ds: readonly (TradeDiscipline | null)[]): { average: number | null; trades: number } {
  const scored = ds.filter((d): d is TradeDiscipline => d !== null && d.answered > 0);
  if (scored.length === 0) return { average: null, trades: 0 };
  return { average: Math.round(scored.reduce((acc, d) => acc + d.score, 0) / scored.length), trades: scored.length };
}

/**
 * Rule edits that keep history attached: a rule whose text is unchanged keeps
 * its id (and so its past checks); new text is a new rule; removed text is
 * deleted. Matching is by trimmed text — reordering is free, rewording a rule
 * makes it a different rule, which is the honest reading of a reworded rule.
 * Points are not part of a rule's identity: re-weighing a rule keeps its id
 * and its answers, and past scores are recomputed with the new weight.
 */
export function diffRules(
  existing: readonly { id: string; text: string }[],
  next: readonly { text: string; points: number }[],
): {
  keep: { id: string; sortOrder: number; points: number }[];
  create: { text: string; points: number; sortOrder: number }[];
  remove: string[];
} {
  const pool = new Map<string, string[]>();
  for (const r of existing) {
    const key = r.text.trim();
    pool.set(key, [...(pool.get(key) ?? []), r.id]);
  }
  const keep: { id: string; sortOrder: number; points: number }[] = [];
  const create: { text: string; points: number; sortOrder: number }[] = [];
  next
    .map((r) => ({ text: r.text.trim(), points: r.points }))
    .filter((r) => r.text)
    .forEach(({ text, points }, sortOrder) => {
      const ids = pool.get(text);
      if (ids?.length) keep.push({ id: ids.shift()!, sortOrder, points });
      else create.push({ text, points, sortOrder });
    });
  const kept = new Set(keep.map((k) => k.id));
  return { keep, create, remove: existing.filter((r) => !kept.has(r.id)).map((r) => r.id) };
}
