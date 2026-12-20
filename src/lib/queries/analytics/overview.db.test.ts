/**
 * The Analytics discipline panel's average discipline score, over a real
 * account: a trade whose checklist was never ticked must not move it.
 */
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { buildFormData, defaultFormValues } from "@/components/trades/trade-form-values";
import { createPlaybook, setRuleCheck, setTradePlaybook } from "@/lib/actions/playbooks";
import { createTrade } from "@/lib/actions/trades";
import { signInAs } from "../../../../test/db/auth";
import { createAccount, createUser, ensureInstruments } from "../../../../test/db/factories";
import { overview } from "./overview";

async function trade(accountId: string, openedAt: string, closedAt: string) {
  const created = await createTrade(
    accountId,
    buildFormData(
      defaultFormValues({
        entryMode: "PRICE",
        symbol: "EURUSD",
        direction: "LONG",
        status: "CLOSED",
        openedAt,
        closedAt,
        entryPrice: "1.10000",
        exitPrice: "1.10200",
        stopLoss: "1.09900",
        volumeLots: "1",
      }),
    ),
  );
  if (!created.ok) throw new Error(JSON.stringify(created));
  return created.id;
}

describe("overview — discipline.avgScore", () => {
  it("averages ticked trades' scores and ignores unticked checklists", async () => {
    await ensureInstruments("EURUSD");
    const user = await createUser();
    const account = await createAccount(user.id);
    signInAs(user.id);
    const pb = await createPlaybook({
      name: "Breakout",
      rules: [
        { text: "Trend agrees", points: 20 },
        { text: "Retest", points: 30 },
        { text: "Risk ≤ 1%", points: 50 },
      ],
    });
    if (!pb.ok) throw new Error(pb.formError);
    const rules = await prisma.playbookRule.findMany({ where: { playbookId: pb.id }, orderBy: { sortOrder: "asc" } });

    const ticked = await trade(account.id, "2026-03-03T08:00:00.000Z", "2026-03-03T09:00:00.000Z");
    const unticked = await trade(account.id, "2026-03-03T10:00:00.000Z", "2026-03-03T11:00:00.000Z");
    await trade(account.id, "2026-03-03T12:00:00.000Z", "2026-03-03T13:00:00.000Z"); // no strategy
    await setTradePlaybook(account.id, ticked, pb.id);
    await setTradePlaybook(account.id, unticked, pb.id);
    await setRuleCheck(account.id, ticked, rules[0].id, true);
    await setRuleCheck(account.id, ticked, rules[1].id, true);
    await setRuleCheck(account.id, ticked, rules[2].id, false);

    const ov = await overview({ userId: user.id, accountId: account.id, from: null, to: null });
    // Ticked: 20 and 30 followed, 50 broke → 50. Unticked: left out.
    expect(ov.discipline.avgScore).toBe(50);
  });

  it("is null when no checklist was ticked", async () => {
    await ensureInstruments("EURUSD");
    const user = await createUser();
    const account = await createAccount(user.id);
    signInAs(user.id);
    await trade(account.id, "2026-03-03T08:00:00.000Z", "2026-03-03T09:00:00.000Z");

    const ov = await overview({ userId: user.id, accountId: account.id, from: null, to: null });
    expect(ov.discipline.avgScore).toBeNull();
  });
});
