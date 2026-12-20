"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { diffRules } from "@/lib/playbook-stats";
import { accountOrFailure } from "./guard";
import { failFields, ok, type ActionResult } from "./result";
import { failT, failZod, tr } from "@/i18n/server-t";
import { vmsg } from "@/i18n/encoded";

/**
 * Playbooks and per-trade checklists. docs/PLAYBOOKS.md.
 * Every playbook query is scoped by userId; a trade is reached through an
 * account the user owns (accountOrFailure), and a playbook or rule attached to
 * it must belong to the same user.
 */

const playbookSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, vmsg("giveName"))
    .max(80, vmsg("maxChars", { max: "80" })),
  description: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().max(2000).optional(),
  ),
  rules: z
    .array(
      z.object({
        text: z.string().max(300, vmsg("ruleTooLong")),
        // Whole points, so a score never shows a fraction nobody entered.
        points: z.number().int(vmsg("rulePoints")).min(1, vmsg("rulePoints")).max(100, vmsg("rulePoints")),
      }),
    )
    .max(30, vmsg("maxRules")),
});

export type PlaybookInput = z.input<typeof playbookSchema>;

function revalidate() {
  revalidatePath("/playbooks");
  revalidatePath("/trades");
}

function duplicateName(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

export async function createPlaybook(input: PlaybookInput): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const parsed = playbookSchema.safeParse(input);
  if (!parsed.success) return failZod(parsed.error.flatten().fieldErrors as Record<string, string[]>);
  try {
    const created = await prisma.playbook.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        rules: {
          create: diffRules([], parsed.data.rules).create.map((r) => ({
            text: r.text,
            points: r.points,
            sortOrder: r.sortOrder,
          })),
        },
      },
    });
    revalidate();
    return ok({ id: created.id });
  } catch (err) {
    if (duplicateName(err)) return failFields({ name: [await tr("duplicatePlaybook")] });
    throw err;
  }
}

export async function updatePlaybook(id: string, input: PlaybookInput): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = playbookSchema.safeParse(input);
  if (!parsed.success) return failZod(parsed.error.flatten().fieldErrors as Record<string, string[]>);
  const existing = await prisma.playbook.findFirst({ where: { id, userId: user.id }, include: { rules: true } });
  if (!existing) return failT("playbookNotFound");

  const diff = diffRules(existing.rules, parsed.data.rules);
  try {
    await prisma.$transaction([
      prisma.playbook.update({
        where: { id },
        data: { name: parsed.data.name, description: parsed.data.description ?? null },
      }),
      prisma.playbookRule.deleteMany({ where: { playbookId: id, id: { in: diff.remove } } }),
      ...diff.keep.map((k) =>
        prisma.playbookRule.update({ where: { id: k.id }, data: { sortOrder: k.sortOrder, points: k.points } }),
      ),
      prisma.playbookRule.createMany({ data: diff.create.map((c) => ({ ...c, playbookId: id })) }),
    ]);
  } catch (err) {
    if (duplicateName(err)) return failFields({ name: [await tr("duplicatePlaybook")] });
    throw err;
  }
  revalidate();
  return ok();
}

export async function setPlaybookArchived(id: string, archived: boolean): Promise<ActionResult> {
  const user = await requireUser();
  const updated = await prisma.playbook.updateMany({ where: { id, userId: user.id }, data: { isArchived: archived } });
  if (updated.count === 0) return failT("playbookNotFound");
  revalidate();
  return ok();
}

/**
 * Delete a strategy for good. Its rules go with it and, through the
 * cascade, every trade's answers to them; the trades themselves stay, with
 * no strategy (Trade.playbookId is SET NULL). Archive is the undoable
 * option, so the UI asks before calling this.
 */
export async function deletePlaybook(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const deleted = await prisma.playbook.deleteMany({ where: { id, userId: user.id } });
  if (deleted.count === 0) return failT("playbookNotFound");
  revalidate();
  return ok();
}

/** Attach a trade to a playbook (or detach with null). Checks against rules
 * of a different playbook no longer apply and are removed. */
export async function setTradePlaybook(
  accountId: string,
  tradeId: string,
  playbookId: string | null,
): Promise<ActionResult> {
  const user = await requireUser();
  const found = await accountOrFailure(accountId);
  if ("failure" in found) return found.failure;
  const trade = await prisma.trade.findFirst({ where: { id: tradeId, accountId: found.account.id } });
  if (!trade) return failT("tradeNotFound");
  if (playbookId) {
    const pb = await prisma.playbook.findFirst({ where: { id: playbookId, userId: user.id } });
    if (!pb) return failT("playbookNotFound");
  }
  await prisma.$transaction([
    prisma.trade.update({ where: { id: trade.id }, data: { playbookId } }),
    prisma.tradeRuleCheck.deleteMany({
      where: { tradeId: trade.id, ...(playbookId ? { rule: { playbookId: { not: playbookId } } } : {}) },
    }),
  ]);
  revalidatePath(`/trades/${trade.id}`);
  revalidate();
  return ok();
}

/** Record whether one rule was followed on one trade; null clears it. */
export async function setRuleCheck(
  accountId: string,
  tradeId: string,
  ruleId: string,
  followed: boolean | null,
): Promise<ActionResult> {
  const found = await accountOrFailure(accountId);
  if ("failure" in found) return found.failure;
  const trade = await prisma.trade.findFirst({ where: { id: tradeId, accountId: found.account.id } });
  if (!trade?.playbookId) return failT("pickPlaybookFirst");
  const rule = await prisma.playbookRule.findFirst({ where: { id: ruleId, playbookId: trade.playbookId } });
  if (!rule) return failT("ruleNotInPlaybook");

  if (followed === null) {
    await prisma.tradeRuleCheck.deleteMany({ where: { tradeId, ruleId } });
  } else {
    await prisma.tradeRuleCheck.upsert({
      where: { tradeId_ruleId: { tradeId, ruleId } },
      create: { tradeId, ruleId, followed },
      update: { followed },
    });
  }
  revalidatePath(`/trades/${tradeId}`);
  revalidatePath("/playbooks");
  return ok();
}
