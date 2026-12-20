# Discipline Points Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Each strategy rule carries points; a trade's discipline is a 0–100 score that loses the points of every broken rule.

**Architecture:**
- A new column, `PlaybookRule.points`.
- The pure functions in `src/lib/playbook-stats.ts` change from counting rules to weighing them.
- Every query that feeds a bar selects `points` as well as `id`.
- The dialog edits rows of text and points.
- Backup and restore carry the points.

**Spec:** `docs/superpowers/specs/2026-12-20-discipline-points-design.md`, which amends `docs/superpowers/specs/2026-12-20-discipline-design.md`.

## Global Constraints

- Everything in the first discipline plan's Global Constraints still holds: tokens only, en and mn message parity, unanswered is never broken, comments say why.
- The schema change is additive only: `points INTEGER NOT NULL DEFAULT 10`.
- Points are whole numbers from 1 to 100, validated in the action with `vmsg` keys.
- `npm run verify` and `npm run test:db` must pass before each commit; `npm run build` and the e2e playbook spec must pass at the end.

## Review Focus

1. Changing only a rule's points must keep its id and its answers. Covered by a `diffRules` unit test.
2. A restore from a file without `rulePoints` must still work, with the default of 10. Covered by an export-schema unit test.
3. A trade with every rule unanswered must have no effect on any average. Covered by an `averageScore` unit test.
4. Breaking one heavy rule must give a low score even when the light rules were followed. Covered by a `tradeDiscipline` unit test.

---

### Task 1: Weighted score (pure)

**Files:** `src/lib/playbook-stats.ts`, `src/lib/playbook-stats.test.ts`

**Produces:**
```ts
export interface TradeDiscipline { score: number; totalPoints: number; lostPoints: number; answered: number; broke: number; unanswered: number }
export type DisciplineTone = "profit" | "warn" | "loss" | "neutral";
export function tradeDiscipline(rules: readonly { id: string; points: number }[], checks: readonly { ruleId: string; followed: boolean }[]): TradeDiscipline | null;
export function disciplineTone(d: TradeDiscipline): DisciplineTone;
export function averageScore(ds: readonly (TradeDiscipline | null)[]): { average: number | null; trades: number };
export function diffRules(existing: readonly { id: string; text: string }[], next: readonly { text: string; points: number }[]):
  { keep: { id: string; sortOrder: number; points: number }[]; create: { text: string; points: number; sortOrder: number }[]; remove: string[] };
```
`pooledCompliance` is removed.

- [ ] **Step 1: Write failing tests.**
  - Rules 20/30/50, with 20 followed and 30 broke → `{score: 70, totalPoints: 100, lostPoints: 30, answered: 2, broke: 1, unanswered: 1}`.
  - Breaking 50 while 20 and 30 are followed → score 50.
  - Checks on stale rule ids are ignored.
  - An empty rule list → null.
  - Tones: all followed → profit; nothing broke with some unanswered → neutral; score 70 with a broken rule → warn; score 40 → loss.
  - `averageScore` skips null entries and entries with `answered === 0`, so [70, 90, unanswered-only, null] → `{average: 80, trades: 2}`, and [] → `{average: null, trades: 0}`.
  - `diffRules` keeps the id when only the points change and carries the new points; the existing `diffRules` test is migrated to the new shape.
- [ ] **Step 2:** Run the tests and see them FAIL.
- [ ] **Step 3:** Implement the functions and update the file header comment.
- [ ] **Step 4:** Run the tests and see them PASS.

### Task 2: Column, actions, queries, backup

**Files:**
- `prisma/schema.prisma`
- `prisma/migrations/20261220000000_rule_points/migration.sql`
- `src/lib/actions/playbooks.ts`
- `src/lib/queries/{trades,playbooks}.ts`
- `src/lib/queries/analytics/{context,overview}.ts`
- `src/app/api/export/data/route.ts`
- `src/lib/export-schema.ts` (and its test)
- `src/lib/actions/restore-store.ts`
- db tests: `trades.db.test.ts`, `overview.db.test.ts`, `src/lib/actions/playbooks.db.test.ts`

**Produces:**
- `PlaybookInput.rules: { text: string; points: number }[]`.
- `TradeListRow.discipline: TradeDiscipline | null`.
- `TradeDetail.playbook.rules[].points`.
- `PlaybookView.rules[].points` and `PlaybookView.score: { average: number | null; trades: number }`, which replaces `compliance`.
- `OverviewData.discipline.avgScore: number | null`, which replaces `rulesFollowedRate`.

- [ ] **Step 1: Update the db tests first.**
  - Create rules with points.
  - Expect a Days row with `score`.
  - Expect overview `avgScore`.
  - Expect a playbook update that changes only points to keep the rule id and its check.
- [ ] **Step 2:** Run them and see them FAIL.
- [ ] **Step 3: Implement.**
  - Write the migration SQL.
  - Validate rules in zod as `{ text: string ≤300; points: int 1..100 }`, at most 30 rules.
  - Update `points` on kept rules.
  - Select `points` wherever rule ids are selected.
  - The export writes `rulePoints`; the schema reads it as optional `number[]`; the restore uses `rulePoints[i] ?? 10`.
  - Apply the migration to the local database with `npx prisma migrate deploy`, then run `npx prisma generate`.
- [ ] **Step 4:** Run the db tests and `npm run verify`; both PASS.

### Task 3: UI and copy

**Files:**
- `src/components/discipline/discipline.tsx` (adds a loss tone)
- `checklist-panel.tsx`
- `trade-days.tsx`
- `playbooks-view.tsx` (the dialog rows, the card and the overall bar)
- `discipline-panel.tsx`
- `messages/*.json`
- `e2e/playbook.spec.ts`

- [ ] **Step 1: Update the e2e spec first.**
  - Fill the rule rows with points 30 and 70.
  - Break the 30-point rule and expect "70 pts · −30 broke".
  - Follow both rules and expect "100 pts".
  - On the Discipline page, expect "Avg. 100".
- [ ] **Step 2:** Run it and see it FAIL.
- [ ] **Step 3: Implement.**
  - Messages:
    - `discipline.score`: en `"{score} pts{lost, plural, =0 {} other { · −# broke}}{unanswered, plural, =0 {} other { · # not checked}}"`, mn `"{score} оноо{lost, plural, =0 {} other { · −# зөрчсөн}}{unanswered, plural, =0 {} other { · # шалгаагүй}}"`.
    - `discipline.average`: en `"Avg. {score} · {trades, plural, one {# trade} other {# trades}}"`, mn `"Дундаж {score} · {trades} арилжаа"`.
    - `dashboard.discipline.avgScore`: en `"Avg. discipline score"`, mn `"Дундаж дисциплины оноо"`.
    - `discipline.points`: en `"{points} pts"`, mn `"{points} оноо"`.
    - Dialog: `rulePoints` ("Points" / "Оноо"), `addRule` ("Add rule" / "Мөр нэмэх"), `removeRule` ("Remove rule" / "Мөр хасах").
    - Drop `discipline.followed`, `rulesFollowed` and the textarea's `rulesPlaceholder`.
    - Reword `rulesHint`.
  - The bar's fill is the score.
- [ ] **Step 4:** Run `npm run verify` and the e2e playbook spec; both PASS.

### Task 4: Docs and the paused review fixes

- [ ] Update `docs/PLAYBOOKS.md` (the score section, replacing the bar section, and its scope versus Analytics).
- [ ] Update `README.md` (the nav has four items; Discipline).
- [ ] Update `docs/I18N.md` ("Playbook" is translated now).
- [ ] Update `docs/ANALYTICS.md` (avg score in the Discipline panel's scope).
- [ ] Update `docs/TRADES.md` (Details shows "Strategy").
- [ ] Update the `discipline-panel.tsx` header comment (four numbers).
- [ ] Run `npm run build`, then take screenshots and look at them.
