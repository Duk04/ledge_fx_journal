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
- **Compliance** — followed answers / all answers, and per rule.

The comparison between the second and third rows is the point. If trades
that followed every rule don't do better than trades that broke one, the
rules are not the edge — and the page says so.

Unanswered is its own state, everywhere: "didn't record it" is not "didn't
follow it". A trade with unanswered rules and no "broke" is in neither group.

## The discipline bar

`DisciplineBar` (`src/components/discipline/discipline.tsx`) draws a
checklist result as a bar and a count. It appears on the trade page's
checklist, on each trade card in the trade list's Days view, on each
strategy card, and once at the top of the Discipline page over every active
(not archived) strategy. The Analytics discipline panel shows the same
pooled figure as a percentage, "Strategy rules followed".

- **One trade** (`tradeDiscipline`): the track is all of the strategy's
  rules, the fill is the rules answered "followed". An unanswered rule is
  empty track — never drawn as broken. No strategy, or a strategy with no
  rules, draws no bar.
- **Many trades** (`pooledCompliance`): the track is the answers given, the
  fill is the "followed" ones — the same compliance as above. Nothing
  answered draws an empty bar reading "no answers yet".
- **Tone** (`disciplineTone`): any "broke" → warn; every rule answered and
  followed → profit; otherwise neutral, because "not ticked yet" is not a
  verdict.

## Editing rules without losing history

Rules are matched by their text when a playbook is saved
(`diffRules`): a rule whose text is unchanged keeps its id, and so its past
answers; reordering is free; new text is a new rule; removed text is deleted
with its answers. Rewording a rule therefore makes it a different rule — the
honest reading, since past answers were to the old wording.

Changing a trade's playbook deletes its answers: they were answers to the
other playbook's rules.

## Ownership

Every playbook query is scoped by `userId`. A trade is reached through an
account the user owns; the playbook it is linked to, and any rule checked on
it, must belong to the same user (checked in the actions; db tests cover a
foreign playbook on create, on link and in a rule check).
