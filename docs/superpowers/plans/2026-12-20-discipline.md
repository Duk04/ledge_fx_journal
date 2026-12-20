# Discipline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the hidden Playbooks feature into a findable "Discipline" page and show a discipline bar for each trade, each strategy and overall.

**Architecture:** No schema change. Three pure functions in `src/lib/playbook-stats.ts` turn a trade's rule checks into counts and a tone; one presentational `DisciplineBar` in `src/components/discipline/discipline.tsx` draws them. The trade list query, the analytics account fetch and the playbooks page feed those functions; the nav moves the page into the always-visible group.

**Tech Stack:** Next.js (read `node_modules/next/dist/docs/` before touching routing), React, Prisma, next-intl, Tailwind tokens, vitest.

**Spec:** `docs/superpowers/specs/2026-12-20-discipline-design.md`

## Global Constraints

- Read `AGENTS.md` first. Its rules hold for every task.
- No Prisma schema change and no migration.
- Unanswered is never broken: a rule with no `TradeRuleCheck` counts toward neither "followed" nor "broke".
- UI: import from the `@/components/ui` barrel; colours only from tokens (`bg-line`, `bg-profit`, `bg-warn`, `bg-ink-3`, `text-ink-3`, `text-warn`). No raw hex, no arbitrary Tailwind value, no stock palette colour.
- Every user-visible string is in both `messages/en.json` and `messages/mn.json` under the same key, non-empty (`src/i18n/config.test.ts` enforces it). Remove keys a task leaves unused.
- User-visible copy says "strategy" / "стратеги" where it said "playbook", except the Settings → Data backup/restore copy, where "strategies" already means backtest strategies. Code identifiers, routes and message key names keep "playbook".
- The route stays `/playbooks`.
- Comments say why; a comment made false by a change is fixed in the same commit (`AGENTS.md`, "Comments").
- Work on a new branch `feat/discipline` from the current HEAD, not on `fix/architecture-review`. Commit only if the owner agreed to commits for this work.
- Done means `npm run verify` passes, plus `npm run build` at the end.

## Review Focus

1. A rule reworded after answers were given: its old checks are deleted with the old rule, and a stale check id must never count. Expected: the bar shows the new rule as unanswered. Test in Task 1 (`ignores checks for rules not in the list`).
2. A strategy with zero rules: no bar anywhere, and no "0/0" text. Tests in Task 1 (`returns null for a strategy with no rules`) and Task 3 (db test, trade without a strategy).
3. A trade with only unanswered rules: it must not pull the Analytics "rules followed" rate down. Test in Task 1 (`pooledCompliance skips parts with nothing answered`).
4. Archived strategies: the overall bar on the Discipline page counts active strategies only, while trades linked to an archived strategy still show their own bar. Covered by a manual check in Task 4, Step 6.
5. The phone tab bar with four items at a 360 px wide screen: labels must not wrap or overflow. Covered by a manual check in Task 4, Step 6.

---

### Task 1: Discipline counts, tone and pooled compliance

**Files:**
- Modify: `src/lib/playbook-stats.ts`
- Test: `src/lib/playbook-stats.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces:
  ```ts
  export interface TradeDiscipline { total: number; followed: number; broke: number }
  export type DisciplineTone = "profit" | "warn" | "neutral";
  export function tradeDiscipline(
    ruleIds: readonly string[],
    checks: readonly { ruleId: string; followed: boolean }[],
  ): TradeDiscipline | null;
  export function disciplineTone(d: TradeDiscipline): DisciplineTone;
  export function pooledCompliance(
    parts: readonly { answered: number; followed: number }[],
  ): { answered: number; followed: number; rate: number | null };
  ```

- [ ] **Step 1: Write the failing tests** in a new `describe("discipline bar inputs")` block:

```ts
it("counts followed and broke out of all the strategy's rules", () => {
  expect(tradeDiscipline(["a", "b", "c"], [{ ruleId: "a", followed: true }, { ruleId: "b", followed: false }]))
    .toEqual({ total: 3, followed: 1, broke: 1 });
});
it("ignores checks for rules not in the list", () => {
  expect(tradeDiscipline(["a"], [{ ruleId: "a", followed: true }, { ruleId: "gone", followed: false }]))
    .toEqual({ total: 1, followed: 1, broke: 0 });
});
it("returns null for a strategy with no rules", () => {
  expect(tradeDiscipline([], [])).toBeNull();
});
it("tones: all followed is profit, any broke is warn, unanswered is not broken", () => {
  expect(disciplineTone({ total: 3, followed: 3, broke: 0 })).toBe("profit");
  expect(disciplineTone({ total: 3, followed: 2, broke: 1 })).toBe("warn");
  expect(disciplineTone({ total: 3, followed: 2, broke: 0 })).toBe("neutral");
  expect(disciplineTone({ total: 0, followed: 0, broke: 0 })).toBe("neutral");
});
it("pooledCompliance skips parts with nothing answered", () => {
  expect(pooledCompliance([{ answered: 4, followed: 3 }, { answered: 0, followed: 0 }, { answered: 2, followed: 2 }]))
    .toEqual({ answered: 6, followed: 5, rate: 5 / 6 });
  expect(pooledCompliance([])).toEqual({ answered: 0, followed: 0, rate: null });
});
```

- [ ] **Step 2: Run** `npx vitest run --project unit src/lib/playbook-stats.test.ts`. Expected: FAIL, the three functions are not exported.

- [ ] **Step 3: Implement the three functions** in `src/lib/playbook-stats.ts`, below `playbookStats`. `disciplineTone` checks in this order: `total === 0` → neutral, `broke > 0` → warn, `followed === total` → profit, otherwise neutral. Extend the file's header comment with one line on why the per-trade bar uses all rules as its length (an unanswered rule is shown as an empty part of the track, not a broken one).

- [ ] **Step 4: Run** the same command. Expected: PASS.

- [ ] **Step 5: Commit** `feat(discipline): per-trade checklist counts and tone`.

---

### Task 2: The bar, on the trade page

**Files:**
- Modify: `src/components/discipline/discipline.tsx` (the owner's stub, three unused imports today: replace its contents)
- Modify: `src/components/trades/checklist-panel.tsx`
- Modify: `messages/en.json`, `messages/mn.json`

**Interfaces:**
- Consumes: `TradeDiscipline`, `DisciplineTone`, `tradeDiscipline`, `disciplineTone` (Task 1).
- Produces:
  ```ts
  export function DisciplineBar(props: {
    filled: number; total: number; tone: DisciplineTone; text: string; className?: string;
  }): React.JSX.Element;
  ```
  No hooks and no `"use client"`, so server components (Task 3) and client components (Tasks 2 and 4) can both render it. The caller passes the translated text.

- [ ] **Step 1: Write `DisciplineBar`.** A row: a rounded `h-1.5` track in `bg-line` (`aria-hidden`), default width `w-16`, overridable through `className`; inside it a fill whose width is `filled / total` (0 when `total` is 0) in `bg-profit` / `bg-warn` / `bg-ink-3` by tone; then `text` in `mono text-xs`, coloured `text-warn` when the tone is warn and `text-ink-3` otherwise. The visible text is what screen readers get. Add a header comment on why unanswered shows as empty track.

- [ ] **Step 2: Add messages.** Add a new top-level namespace `discipline` with `"followed"`: en `"{followed}/{total} followed"`, mn `"{followed}/{total} баримталсан"`.

- [ ] **Step 3: Use it in `ChecklistPanel`.**
  - Compute `const d = playbook ? tradeDiscipline(playbook.rules.map((r) => r.id), answered checks) : null`, where the answered checks are the rules whose `followed !== null`.
  - Pass `actions={d ? <DisciplineBar filled={d.followed} total={d.total} tone={disciplineTone(d)} text={tD("followed", { followed: String(d.followed), total: String(d.total) })} /> : undefined}` to `PanelHeader`.
  - Drop the `caption`, and delete the `answered` / `broken` locals.
  - Delete the now-unused keys `trades.detail.checklist.rulesBroken`, `.byTheBook` and `.answered` from both message files.
  - Update the component's doc comment.

- [ ] **Step 4: Run** `npm run verify`. Expected: typecheck, lint, format and unit tests all pass (the i18n key-parity test included).

- [ ] **Step 5: Commit** `feat(discipline): a discipline bar on the trade page's checklist`.

---

### Task 3: The bar in the Days view

**Files:**
- Modify: `src/lib/queries/trades.ts`
- Modify: `src/components/trades/trade-days.tsx`
- Test: `src/lib/queries/trades.db.test.ts`

**Interfaces:**
- Consumes: `tradeDiscipline` (Task 1), `DisciplineBar` (Task 2), message `discipline.followed` (Task 2).
- Produces: `TradeListRow.discipline: TradeDiscipline | null`. It is null when the trade has no strategy or its strategy has no rules.

- [ ] **Step 1: Write the failing db test** in the `listTradeDays` describe:

```ts
it("carries each trade's checklist counts, and none for a trade without a strategy", async () => {
  const { user, account } = await setup();
  const pb = await createPlaybook({ name: "Breakout", rules: ["Trend agrees", "Retest", "Risk ≤ 1%"] });
  if (!pb.ok) throw new Error(pb.formError);
  const withStrategy = await trade(account.id, "2026-03-03T08:00:00.000Z", "2026-03-03T09:00:00.000Z");
  const without = await trade(account.id, "2026-03-03T10:00:00.000Z", "2026-03-03T11:00:00.000Z");
  await setTradePlaybook(account.id, withStrategy, pb.id);
  const rules = await prisma.playbookRule.findMany({ where: { playbookId: pb.id }, orderBy: { sortOrder: "asc" } });
  await setRuleCheck(account.id, withStrategy, rules[0].id, true);
  await setRuleCheck(account.id, withStrategy, rules[1].id, false);

  const { days } = await listTradeDays({ userId: user.id, accountId: account.id, timezone: "UTC" });
  const byId = new Map(days[0].trades.map((t) => [t.id, t.discipline]));
  expect(byId.get(withStrategy)).toEqual({ total: 3, followed: 1, broke: 1 });
  expect(byId.get(without)).toBeNull();
});
```

Import `createPlaybook`, `setTradePlaybook` and `setRuleCheck` from `@/lib/actions/playbooks`.

- [ ] **Step 2: Run** `npm run test:db -- src/lib/queries/trades.db.test.ts` (needs the local Postgres from `docs/TESTING.md`). Expected: FAIL, `discipline` is undefined. If no database is reachable, say so in the task report and rely on Step 4's typecheck plus Task 6's manual check. Do not skip silently.

- [ ] **Step 3: Implement.**
  - Add `playbook: { select: { rules: { select: { id: true } } } }` and `ruleChecks: { select: { ruleId: true, followed: true } }` to `LIST_INCLUDE`. They ride on the query's existing account-scoped `where`, so no new scoping is needed.
  - Add `discipline` to `TradeListRow` with a doc comment, and set it in `serializeListRow` through `tradeDiscipline`.
  - In `TradeDays`, under each card's header row and above the screenshot, render `DisciplineBar` with `className="w-24"` when `trade.discipline` is non-null, using `getTranslations("discipline")` for the text.

- [ ] **Step 4: Run** `npm run test:db -- src/lib/queries/trades.db.test.ts` and then `npm run verify`. Expected: both PASS.

- [ ] **Step 5: Commit** `feat(discipline): the Days view shows each trade's discipline bar`.

---

### Task 4: The Discipline page and the nav

**Files:**
- Modify: `src/components/shell/nav-items.ts`, `src/components/shell/nav-items.test.ts`
- Modify: `src/components/playbooks/playbooks-view.tsx`
- Modify: `messages/en.json`, `messages/mn.json`
- Modify: `docs/PLAYBOOKS.md`

**Interfaces:**
- Consumes: `pooledCompliance` and `disciplineTone` (Task 1), `DisciplineBar` (Task 2). `PlaybookView` is unchanged: `rules[].answered`, `rules[].followed` and `isArchived` are already there.
- Produces: nav label key `nav.discipline`; messages `discipline.overall` and `discipline.noAnswers`.

- [ ] **Step 1: Update the failing nav test.** In `nav-items.test.ts`, expect `MOBILE_NAV` hrefs to equal `["/", "/trades", "/trades/import", "/playbooks"]`. The "every destination is still listed" list is unchanged.

- [ ] **Step 2: Run** `npx vitest run --project unit src/components/shell/nav-items.test.ts`. Expected: FAIL.

- [ ] **Step 3: Move the item.**
  - Move `{ href: "/playbooks", label: "discipline", icon: ListChecks }` from `more` to the end of `desk`.
  - Rewrite the header comment's "Three things are always in sight" paragraph to say four, and why: checking a trade against your own rules is part of the daily loop.
  - Rename the message key `nav.playbooks` to `nav.discipline` (en `"Discipline"`, mn `"Дисциплин"`). Grep `src/` for any other reader of `nav.playbooks` first.
  - Run the test again. Expected: PASS.

- [ ] **Step 4: Change the copy.**
  - `playbooks.title`: en `"Discipline"`, mn `"Дисциплин"`.
  - `playbooks.hint`: en `"Your strategies, the rules you check each trade against, and how often you keep them — results from {account}"`, mn `"Таны стратегиуд, арилжаа бүрийг тулгадаг дүрмүүд, тэдгээрийг хэр барьж байгаа нь — {account} дансны үр дүн"`.
  - Add `discipline.overall`: en `"All strategies"`, mn `"Бүх стратеги"`.
  - Add `discipline.noAnswers`: en `"no answers yet"`, mn `"хариулт алга"`.
  - Then, in the user-visible values under `playbooks.*`, `trades.detail.checklist.*`, the trade form's playbook fields and the playbook error messages, replace "playbook" with "strategy" in en and "playbook" with "стратеги" in mn, with correct case endings. Leave Settings → Data alone (see Global Constraints).

- [ ] **Step 5: Draw the bars in `PlaybooksView`.**
  - Above the list, when there is at least one active strategy, add a `Panel` titled `discipline.overall`. Its body is a `DisciplineBar` with `className="w-48"`, fed by `pooledCompliance` over the rules of the **non-archived** strategies.
    - With answers: text is `discipline.followed` with the pooled counts, and tone is `disciplineTone({ total: answered, followed, broke: answered - followed })`.
    - With none: `filled 0, total 0, tone "neutral", text discipline.noAnswers`.
  - In `PlaybookCard`, show the same bar for that one strategy as the first line of the left `PanelBody`. The header caption then only says "archived" when it applies.
  - Delete the now-unused keys `playbooks.card.compliance` and `playbooks.card.noChecklists`.

- [ ] **Step 6: Check by hand** with `npm run dev`:
  - The nav shows Discipline in the top group.
  - The phone tab bar at 360 px wide shows four labels without wrapping or overflow.
  - Archiving a strategy removes it from the overall bar but not from its trades' bars in the Days view.

- [ ] **Step 7: Update `docs/PLAYBOOKS.md`.**
  - Add `src/components/discipline/` to "Owns".
  - Add a short "The discipline bar" section: what the length, fill and tone mean, and that unanswered is an empty part of the track.
  - Note that the page is titled Discipline in the nav and the copy says "strategy".

- [ ] **Step 8: Run** `npm run verify`. Expected: PASS.

- [ ] **Step 9: Commit** `feat(discipline): Playbooks becomes Discipline, in the main nav, with overall and per-strategy bars`.

---

### Task 5: "Strategy rules followed" on the Analytics discipline panel

**Files:**
- Modify: `src/lib/queries/analytics/context.ts`
- Modify: `src/lib/queries/analytics/overview.ts`
- Modify: `src/components/dashboard/discipline-panel.tsx`
- Modify: `messages/en.json`, `messages/mn.json`

**Interfaces:**
- Consumes: `tradeDiscipline` and `pooledCompliance` (Task 1).
- Produces: `OverviewData["discipline"].rulesFollowedRate: number | null`.

- [ ] **Step 1: Fetch the inputs.** Add `playbook: { select: { rules: { select: { id: true } } } }` and `ruleChecks: { select: { ruleId: true, followed: true } }` to the trade `select` in `fetchAccountData`. Add fields only. Heed that file's comment: do not wrap or copy the function.

- [ ] **Step 2: Compute.** In `overview()`, over the existing `planRows`:

```ts
const rulesFollowedRate = pooledCompliance(
  planRows.flatMap((t) => {
    const d = t.playbook ? tradeDiscipline(t.playbook.rules.map((r) => r.id), t.ruleChecks) : null;
    return d ? [{ answered: d.followed + d.broke, followed: d.followed }] : [];
  }),
).rate;
```

Add `rulesFollowedRate` to the `discipline` type and to the return value.

- [ ] **Step 3: Show it.** In `DisciplinePanel`, add a `Row` after "Plan followed":
  - Label: `t("rulesFollowed")`.
  - Value: `<Percent value={rulesFollowedRate} />`, or `"—"` with hint `t("notRecordedOnTrades")` when null.
  - Message `dashboard.discipline.rulesFollowed`: en `"Strategy rules followed"`, mn `"Стратегийн дүрэм баримталсан"`.

- [ ] **Step 4: Run** `npm run verify`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(discipline): strategy-rule compliance on the Analytics discipline panel`.

---

### Task 6: Whole-feature verification

- [ ] **Step 1:** `npm run verify`. Expected: PASS.
- [ ] **Step 2:** `npm run test:db` if a database is reachable. Expected: PASS. If none is reachable, report that.
- [ ] **Step 3:** `npm run build`. Expected: success. This is the only check that catches a client/server boundary mistake, such as `DisciplineBar` imported where it shouldn't be.
- [ ] **Step 4:** In the running app (the `run` skill), on a trade with a strategy, go through each screen in light and dark themes:
  - On the trade page, answer one rule "Broke" and see the bar turn warn.
  - Open the Days view.
  - Open the Discipline page.
  - Open Analytics → Equity.
  - Report what was seen, with screenshots.
