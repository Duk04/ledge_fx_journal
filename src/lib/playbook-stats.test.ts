import { describe, expect, it } from "vitest";
import { Decimal } from "decimal.js";
import {
  diffRules,
  averageScore,
  disciplineTone,
  playbookStats,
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
      [
        { text: "Risk ≤ 1%", points: 10 },
        { text: "  Trend agrees ", points: 10 },
        { text: "Clean retest", points: 10 },
        { text: "", points: 10 },
      ],
    );
    expect(d.keep).toEqual([
      { id: "2", sortOrder: 0, points: 10 },
      { id: "1", sortOrder: 1, points: 10 },
    ]);
    expect(d.create).toEqual([{ text: "Clean retest", points: 10, sortOrder: 2 }]);
    expect(d.remove).toEqual(["3"]);
  });

  it("keeps a rule's id when only its points change, and carries the new points", () => {
    const d = diffRules([{ id: "1", text: "Fibo drawn" }], [{ text: "Fibo drawn", points: 30 }]);
    expect(d).toEqual({ keep: [{ id: "1", sortOrder: 0, points: 30 }], create: [], remove: [] });
  });
});

describe("discipline score", () => {
  const rules = [
    { id: "h1", points: 20 },
    { id: "fibo", points: 30 },
    { id: "calm", points: 50 },
  ];
  const check = (ruleId: string, followed: boolean) => ({ ruleId, followed });

  it("deducts the points of broken rules from 100; unanswered deducts nothing", () => {
    expect(tradeDiscipline(rules, [check("h1", true), check("fibo", false)])).toEqual({
      score: 70,
      totalPoints: 100,
      lostPoints: 30,
      answered: 2,
      broke: 1,
      unanswered: 1,
    });
  });

  it("weighs a heavy broken rule more than light followed ones", () => {
    expect(tradeDiscipline(rules, [check("h1", true), check("fibo", true), check("calm", false)])?.score).toBe(50);
  });

  it("ignores checks for rules the strategy no longer has", () => {
    expect(tradeDiscipline([{ id: "h1", points: 20 }], [check("h1", true), check("gone", false)])).toEqual({
      score: 100,
      totalPoints: 20,
      lostPoints: 0,
      answered: 1,
      broke: 0,
      unanswered: 0,
    });
  });

  it("returns null for a strategy with no rules", () => {
    expect(tradeDiscipline([], [])).toBeNull();
  });

  it("tones: all followed profit, untouched neutral, broken warn, below 50 loss", () => {
    const d = (score: number, broke: number, unanswered: number) => ({
      score,
      totalPoints: 100,
      lostPoints: 100 - score,
      answered: 3 - unanswered,
      broke,
      unanswered,
    });
    expect(disciplineTone(d(100, 0, 0))).toBe("profit");
    expect(disciplineTone(d(100, 0, 1))).toBe("neutral");
    expect(disciplineTone(d(70, 1, 0))).toBe("warn");
    expect(disciplineTone(d(50, 1, 0))).toBe("warn");
    expect(disciplineTone(d(40, 2, 0))).toBe("loss");
  });

  it("averages only trades with at least one answer", () => {
    const a = tradeDiscipline(rules, [check("fibo", false)]); // 70
    const b = tradeDiscipline(rules, [check("h1", false)]); // 80
    const untouched = tradeDiscipline(rules, []);
    expect(averageScore([a, b, untouched, null])).toEqual({ average: 75, trades: 2 });
    expect(averageScore([])).toEqual({ average: null, trades: 0 });
  });
});
