# Discipline — design (short)

Status: approved by the owner, 2026-12-20.

## Intent

The owner wants to write a strategy down as a checklist of the things they
look for, tick that checklist on each trade themselves, and see — as a bar —
whether the entry was disciplined. The point is to see in numbers whether
they keep their own rules, and so take fewer rule-breaking entries.

Most of this already exists as **Playbooks** (docs/PLAYBOOKS.md): a playbook
is a name plus rules, a trade links to one, and each rule is answered
"followed" / "broke" on the trade page. It is hidden under "More tools",
named with an English word the owner doesn't use, and shows no bar — only a
caption such as "2 rules broken".

## Goals

- The feature is findable: "Discipline" (mn: "Дисциплин") in the always-
  visible nav group, next to Overview / Trades / Import.
- A **discipline bar** wherever a trade's checklist result is shown:
  - on the trade page, in the checklist panel's header;
  - on each trade card in the Days view of the trade list, so the bar sits
    beside the screenshot.
- The Discipline page (today's /playbooks) shows each strategy's overall
  compliance as the same bar, above the existing "by the book vs broke a
  rule" comparison.
- The Discipline panel gains one row: the share of strategy-rule answers
  that were "followed", over the same trades the panel already covers.
  **Correction after approval:** the approved design put this on the
  Overview, but the Overview has had no Discipline panel since aab9311 —
  it lives on Analytics → Equity, which is under "More tools". So the row
  goes on that panel, and the Discipline page itself opens with one overall
  bar across the active strategies, so the overall figure is still one
  click from the nav. Flagged to the owner with the plan.
- The copy says "strategy" (mn "стратеги"), the owner's word, wherever it
  now says "playbook" to the user. Code identifiers keep "playbook".

## Non-goals

- A pre-trade checklist (ticking before entry, at the chart). Trades arrive
  by import, so a pre-trade record would have to be matched to a trade later;
  the owner chose review-after-import.
- A rating scale per rule. Answers stay yes / no / unanswered.
- A bar in the table view of the trade list. Days view only.
- Any schema change. Playbook, PlaybookRule and TradeRuleCheck already hold
  everything needed.

## Anti-goals

- Counting an unanswered rule as broken. "Didn't record it" is not "didn't
  follow it" — the rule everywhere in docs/PLAYBOOKS.md and playbook-stats.ts.
  The bar must show unanswered as its own (empty) state.
- Removing anything. The old `followedPlan` row on the Discipline panel
  stays; the /playbooks URL keeps working.
- A raw hex or stock palette colour for the bar (AGENTS.md, UI).

## The bar

For one trade with a strategy of N rules, of which F were answered
"followed", B "broke" and the rest unanswered:

- Track length = N. Filled length = F. Text beside it: "F/N".
- Tone: every rule answered and followed → profit; any broke → warn;
  otherwise (some unanswered, none broke) → neutral.
- No strategy linked → no bar on the Days card (nothing to measure); the
  trade page keeps its existing "pick a strategy" control.
- Strategy with zero rules → no bar.

For a strategy or the Overview (many trades): filled share = compliance as
`playbookStats` already defines it (followed answers / answered answers);
null compliance → empty neutral track with "—".

The bar is labelled for screen readers by its text ("4/5 followed"), not by
colour alone.

## Approaches considered

1. **Build on Playbooks (chosen).** Rename in the nav, add the bar to the
   three places above, add one Overview row. No new tables; history the
   owner has already recorded carries over. Cost: the URL still says
   /playbooks.
2. **A new, separate Discipline feature.** Its own tables and page. Rejected:
   duplicates Playbooks almost exactly, splits the owner's history in two,
   and adds a feature to an app the owner wants smaller.
3. **Pre-trade checklist page.** Rejected by the owner (see Non-goals).

## Decided (Claude's calls, stated to the owner)

- The route stays `/playbooks`; only the label changes. A redirect-only
  rename buys nothing the owner sees.
- The phone tab bar is the always-visible nav group, so it grows from three
  to four items.
- The bar is a domain component in `src/components/discipline/` (where the
  owner had already started a file), not a new `src/components/ui/`
  primitive: it encodes playbook semantics (the unanswered state, the tones).
- The per-trade counts (N, F, B) come from a pure function next to
  `playbookStats` in `src/lib/playbook-stats.ts`, with unit tests.

## Left to the builder

- Exact sizes and placement of the bar inside the Days card and the panel
  header, within the existing tokens.
- The query shape for the Days view's per-trade counts (it must stay scoped
  through the active account like the rest of `src/lib/queries/trades.ts`).
- Message key names, in both `messages/en.json` and `messages/mn.json`.
- Updating docs/PLAYBOOKS.md, the nav-items header comment and
  `nav-items.test.ts` to match.
