# Discipline — points per rule (short design)

Status: approved by the owner, 2026-12-20. Amends
`2026-12-20-discipline-design.md`: the bar measured "rules followed out of
rules"; the owner wants each checklist line to carry its own points
("1h-ийг харсан 20, Fibo татсан 30, Emotional өдөр биш 50"), so breaking a
heavy rule costs more than breaking a light one.

## The score (owner's choice: "deduct from 100")

For one trade with a strategy:

- Each rule has `points`, a whole number 1–100, default 10.
- `score = round(100 × (1 − lostPoints / totalPoints))`, where
  `lostPoints` is the sum of points of rules answered "broke" and
  `totalPoints` is the sum over all the strategy's rules.
- An unanswered rule deducts nothing, and the text says how many were not
  checked. "Didn't record it" is still not "didn't follow it".
- No strategy, or a strategy with no rules → no score, no bar.
- Tone:
  - every rule answered and none broke → profit;
  - none broke but some unanswered → neutral;
  - broke and score ≥ 50 → warn;
  - score < 50 → loss.
- Bar fill is the score. Text: en "70 pts · −30 broke · 1 not checked", mn
  "70 оноо · −30 зөрчсөн · 1 шалгаагүй". The parts with zero are left out.

Over many trades (strategy card, "All strategies", Analytics), the figure is
the **average score** of the trades with at least one answer. Trades with
nothing ticked are left out, as before. Pooled bars stay neutral
(see the earlier ruling: a verdict colour belongs to single trades). The
Analytics row becomes "Avg. discipline score", shown as a whole number.

## Where points are set and shown

- **Strategy dialog:** the rules textarea becomes a list of rows, each a
  text input, a points input and a remove button, plus "Add rule".
- **Trade page checklist:** each rule shows its points.
- **Strategy card:** each rule shows its points beside its followed/answered
  count.

## Data

- **Migration:** `playbook_rules.points INTEGER NOT NULL DEFAULT 10`.
  Existing rules all weigh 10, so existing scores equal the old share.
- **Editing rules:** text-matching in `diffRules` keeps working. A kept rule
  gets its new points, so changing a rule's points keeps its history, and
  past scores are recomputed with the new weight.
- **Backup:** the export writes `rulePoints`, an array parallel to `rules`.
  It is optional on read, so old files restore with the default.

## Non-goals

- Points on the daily journal checklist.
- A pre-trade checklist.
- Negative points.
- Per-trade overrides of a rule's points.
