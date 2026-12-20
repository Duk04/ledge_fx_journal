import { describe, expect, it } from "vitest";
import { Decimal } from "decimal.js";
import {
  diffRules,
  disciplineTone,
  playbookStats,
  pooledCompliance,
  tradeDiscipline,
  type PlaybookTrade,
} from "./playbook-stats";

const row = (pnl: number) => ({
  netPnl: new Decimal(pnl),
  rMultiple: new Decimal(pnl / 100),
  outcome: pnl > 0 ? ("WIN" as const) : ("LOSS" as const),
  openedAt: new Date(),
  closedAt: new Date(),
  holdingMinutes: 60,
});
const t = (pnl: number, checks: [string, boolean][]): PlaybookTrade => ({
  row: row(pnl),
  checks: checks.map(([ruleId, followed]) => ({ ruleId, followed })),
});

describe("playbookStats", () => {
  const rules = ["a", "b"];
  const trades = [
    t(200, [
      ["a", true],
      ["b", true],
    ]), // by the book
    t(150, [
      ["a", true],
      ["b", true],
    ]), // by the book
    t(-100, [
      ["a", false],
      ["b", true],
    ]), // broke a rule
    t(-100, [["a", true]]), // half answered, no "no": neither group
  ];
  const s = playbookStats(rules, trades);

  it("splits by-the-book trades from rule-breaking ones", () => {
    expect(s.byTheBook.tradeCount).toBe(2);
    expect(s.byTheBook.netPnl.toString()).toBe("350");
    expect(s.brokeARule.tradeCount).toBe(1);
    expect(s.all.tradeCount).toBe(4);
  });

  it("measures compliance over answered checks only", () => {
    expect(s.compliance).toBeCloseTo(6 / 7);
    expect(s.rules).toEqual([
      { ruleId: "a", answered: 4, followed: 3 },
      { ruleId: "b", answered: 3, followed: 3 },
    ]);
  });

  it("ignores checks for rules no longer in the playbook", () => {
    expect(
      playbookStats(
        ["a"],
        [
          t(100, [
            ["gone", false],
            ["a", true],
          ]),
        ],
      ).brokeARule.tradeCount,
    ).toBe(0);
  });
});

describe("diffRules", () => {
  it("keeps ids of unchanged rules across a reorder, creates new text, removes the rest", () => {
    const d = diffRules(
      [
        { id: "1", text: "Trend agrees" },
        { id: "2", text: "Risk ≤ 1%" },
        { id: "3", text: "No news" },
      ],
      ["Risk ≤ 1%", "  Trend agrees ", "Clean retest", ""],
    );
    expect(d.keep).toEqual([
      { id: "2", sortOrder: 0 },
      { id: "1", sortOrder: 1 },
    ]);
    expect(d.create).toEqual([{ text: "Clean retest", sortOrder: 2 }]);
    expect(d.remove).toEqual(["3"]);
  });
});

describe("discipline bar inputs", () => {
  it("counts followed and broke out of all the strategy's rules", () => {
    expect(
      tradeDiscipline(
        ["a", "b", "c"],
        [
          { ruleId: "a", followed: true },
          { ruleId: "b", followed: false },
        ],
      ),
    ).toEqual({ total: 3, followed: 1, broke: 1 });
  });

  it("ignores checks for rules not in the list", () => {
    expect(
      tradeDiscipline(
        ["a"],
        [
          { ruleId: "a", followed: true },
          { ruleId: "gone", followed: false },
        ],
      ),
    ).toEqual({ total: 1, followed: 1, broke: 0 });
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
    expect(
      pooledCompliance([
        { answered: 4, followed: 3 },
        { answered: 0, followed: 0 },
        { answered: 2, followed: 2 },
      ]),
    ).toEqual({ answered: 6, followed: 5, rate: 5 / 6 });
    expect(pooledCompliance([])).toEqual({ answered: 0, followed: 0, rate: null });
  });
});
