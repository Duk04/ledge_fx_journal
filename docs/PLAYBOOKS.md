# Playbooks

Owns: `src/lib/playbook-stats.ts` (pure), `src/lib/actions/playbooks.ts`,
`src/lib/queries/playbooks.ts`, `src/components/playbooks/`,
`src/components/trades/checklist-panel.tsx`, `src/components/discipline/`,
`/playbooks`.

To the user this is **Discipline** (mn "Дисциплин"): the nav item, in the
always-visible group, and the page title. The copy calls a playbook a
**strategy** ("стратеги"), the owner's own word; code, routes and message
keys keep "playbook". Settings → Data still says "playbooks", because there
"strategies" already means backtest strategies.

A playbook is a setup you trade, written down: a name and the rules that
make a trade one of it ("H4 trend agrees", "retest of the Asian high",
"risk ≤ 1%"). A trade is linked to one (in the trade form, or on the trade
page), and its checklist records, rule by rule, whether it was followed.

## What it measures

Per playbook, over the active account's trades:

- **All trades** — the setup's plain results.
- **By the book** — trades where every rule was answered and every answer
  was "followed".
- **Broke a rule** — trades with at least one "broke".
- **Compliance** — per rule: followed answers / answers. The strategy as a
  whole is measured by the discipline score below.

The comparison between the second and third rows is the point. If trades
that followed every rule don't do better than trades that broke one, the
rules are not the edge — and the page says so.

Unanswered is its own state, everywhere: "didn't record it" is not "didn't
follow it". A trade with unanswered rules and no "broke" is in neither group.

## The discipline score

Each rule carries **points**, 1–100 (default 10): what breaking it costs.
The owner sets them in the strategy dialog, one row per rule.

- **One trade** (`tradeDiscipline`):
  - The score starts at 100 and loses the share of the strategy's points
    that were broken: `round(100 × (1 − lostPoints / totalPoints))`.
  - An unanswered rule deducts nothing, and the text says how many were not
    checked ("70 pts · −30 broke · 1 not checked").
  - No strategy, or a strategy with no rules, has no score.
- **Tone** (`disciplineTone`):
  - any "broke" → warn, or loss once the score is below 50;
  - nothing broke and every rule answered → profit;
  - otherwise neutral, because "not ticked yet" is not a verdict.
- **Many trades** (`averageScore`): the average score of the trades with at
  least one answer. A trade with nothing ticked would score 100 for doing
  nothing, so it is left out. Average bars are always neutral: over a
  history some broken rule is near certain, and a verdict colour would stay
  amber for good.

`DisciplineBar` (`src/components/discipline/discipline.tsx`) draws the score
in four places:

- the trade page's checklist;
- each trade card in the trade list's Days view;
- each strategy card;
- once at the top of the Discipline page, over the trades of every active
  (not archived) strategy, each trade counted once.

The Analytics discipline panel shows "Avg. discipline score" by the same
`averageScore`, but over a different set of trades: those **opened in the
selected range**, archived strategies included. Two different numbers are
therefore expected, not a bug.

Re-weighing a rule keeps its id and its answers (`diffRules` matches on
text), so every past score is recomputed with the new weight. The JSON
backup carries the weights as `rulePoints`, parallel to `rules`. Older files
without them restore every rule at 10.

## Editing rules without losing history

Rules are matched by their text when a playbook is saved
(`diffRules`): a rule whose text is unchanged keeps its id, and so its past
answers; reordering is free; new text is a new rule; removed text is deleted
with its answers. Rewording a rule therefore makes it a different rule — the
honest reading, since past answers were to the old wording.

Changing a trade's playbook deletes its answers: they were answers to the
other playbook's rules.

## Archiving and deleting

Archive hides a strategy from pickers and from the overall bar but keeps
everything; it is undone with Restore. Delete (`deletePlaybook`, behind a
confirmation) removes the strategy, its rules and every trade's answers to
them for good. The trades stay, with no strategy (`Trade.playbookId` is
`SET NULL`).

## Ownership

Every playbook query is scoped by `userId`. A trade is reached through an
account the user owns; the playbook it is linked to, and any rule checked on
it, must belong to the same user (checked in the actions; db tests cover a
foreign playbook on create, on link and in a rule check).
