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
 *  - the discipline bar (components/discipline) measures one trade against
 *    ALL of its strategy's rules, not just the answered ones: an unanswered
 *    rule is drawn as empty track, so "3/5" reads as "two not ticked yet"
 *    without ever being painted as broken.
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
  /** Rules the trade's strategy has — the length of the bar. */
  total: number;
  followed: number;
  broke: number;
}

export type DisciplineTone = "profit" | "warn" | "neutral";

/**
 * One trade's checklist as counts. Checks for rules the strategy no longer
 * has are ignored: a reworded rule is a new rule (see `diffRules`), and an
 * answer to the old wording says nothing about the new one. Null when the
 * strategy has no rules — there is nothing to measure, and "0/0" would read
 * as a result.
 */
export function tradeDiscipline(
  ruleIds: readonly string[],
  checks: readonly { ruleId: string; followed: boolean }[],
): TradeDiscipline | null {
  if (ruleIds.length === 0) return null;
  const ruleSet = new Set(ruleIds);
  let followed = 0;
  let broke = 0;
  for (const c of checks) {
    if (!ruleSet.has(c.ruleId)) continue;
    if (c.followed) followed++;
    else broke++;
  }
  return { total: ruleIds.length, followed, broke };
}

/**
 * Any broken rule is a warning even if the rest were followed — one broken
 * rule is what makes an entry undisciplined. Only a full, all-followed
 * checklist earns the profit colour; a partly answered one with nothing
 * broken stays neutral, because "not ticked yet" is not a verdict.
 */
export function disciplineTone(d: TradeDiscipline): DisciplineTone {
  if (d.total === 0) return "neutral";
  if (d.broke > 0) return "warn";
  if (d.followed === d.total) return "profit";
  return "neutral";
}

/**
 * Compliance over many trades or rules: followed answers / all answers,
 * summed before dividing, so a trade with one rule weighs no more than one
 * answer. Parts with nothing answered add nothing — an unticked checklist
 * must not drag the rate down.
 */
export function pooledCompliance(parts: readonly { answered: number; followed: number }[]): {
  answered: number;
  followed: number;
  rate: number | null;
} {
  let answered = 0;
  let followed = 0;
  for (const p of parts) {
    answered += p.answered;
    followed += p.followed;
  }
  return { answered, followed, rate: answered ? followed / answered : null };
}

/**
 * Rule edits that keep history attached: a rule whose text is unchanged keeps
 * its id (and so its past checks); new text is a new rule; removed text is
 * deleted. Matching is by trimmed text — reordering is free, rewording a rule
 * makes it a different rule, which is the honest reading of a reworded rule.
 */
export function diffRules(
  existing: readonly { id: string; text: string }[],
  next: readonly string[],
): { keep: { id: string; sortOrder: number }[]; create: { text: string; sortOrder: number }[]; remove: string[] } {
  const pool = new Map<string, string[]>();
  for (const r of existing) {
    const key = r.text.trim();
    pool.set(key, [...(pool.get(key) ?? []), r.id]);
  }
  const keep: { id: string; sortOrder: number }[] = [];
  const create: { text: string; sortOrder: number }[] = [];
  next
    .map((t) => t.trim())
    .filter(Boolean)
    .forEach((text, sortOrder) => {
      const ids = pool.get(text);
      if (ids?.length) keep.push({ id: ids.shift()!, sortOrder });
      else create.push({ text, sortOrder });
    });
  const kept = new Set(keep.map((k) => k.id));
  return { keep, create, remove: existing.filter((r) => !kept.has(r.id)).map((r) => r.id) };
}
