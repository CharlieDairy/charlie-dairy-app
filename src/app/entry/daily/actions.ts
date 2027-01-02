"use server";

import { formatDate } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { requirePermission, hasPermission, assertNotBackdated, runAction } from "@/lib/access";
import { reqDate } from "@/lib/validate";
import { planDailySheet, runSheetWrites, type SheetIssue } from "@/lib/dailySheetPlan";
import { revalidatePath } from "next/cache";
import { repostFeedCosts } from "@/lib/feedCosting";
import { assertStockHolds } from "@/lib/feedStockGuard";

export type FormState = { success: boolean; message: string; issues?: SheetIssue[] } | undefined;

export async function saveDailySheet(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(() => saveImpl(formData));
}

// Every entry on the sheet is judged on its own: the good ones are saved and the others are sent back by name, so one
// wrong figure never stops the rest of the day. The rules themselves are in src/lib/dailySheetPlan.ts.
async function saveImpl(fd: FormData): Promise<FormState> {
  const user = await requirePermission("milk", "CREATE");
  const date = reqDate(fd, "date", "Date");
  assertNotBackdated(date, user, "Date");

  const plan = await planDailySheet(fd, {
    date,
    userName: user.name,
    isAdmin: user.role === "ADMIN", // anything already saved for the day is locked for everyone else
    canFeed: hasPermission(user, "feed", "CREATE"),
    db: prisma,
    checkStock: assertStockHolds,
  });
  const { saved, failed } = await runSheetWrites(plan.writes, (ops) => prisma.$transaction(ops));
  const issues = [...plan.issues, ...failed];

  let costNote = "";
  const feeds = saved.flatMap((w) => (w.feed ? [w.feed] : []));
  if (feeds.length > 0) {
    try {
      await repostFeedCosts(feeds, user.name); // feeds are costed first-in, first-out
    } catch (e) {
      console.error("[daily sheet] feed costs could not be recalculated", e);
      costNote = " The figures are saved, but feed costs could not be recalculated just now.";
    }
  }

  if (saved.length > 0) {
    for (const p of ["/entry/daily", "/entry/milking", "/entry/milk-sale", "/entry/feed", "/admin", "/admin/reports/herd", "/admin/reports/milk-sales", "/admin/reports/reconciliation", "/admin/reports/feed", "/admin/reports/balance-sheet", "/admin/reports/ar-aging", "/admin/reports/milk-analytics", "/admin/reports/animal-pnl", "/admin/customers"]) revalidatePath(p);
  }

  if (saved.length === 0 && issues.length === 0 && plan.same === 0 && plan.ambiguous.length === 0) {
    return { success: false, message: "Nothing to save. Type at least one number on the sheet." };
  }

  const day = date.toISOString().slice(0, 10);
  const parts = [`${saved.reduce((n, w) => n + w.created, 0)} added`, `${saved.reduce((n, w) => n + w.changed, 0)} changed`, `${plan.same} already saved`];
  if (saved.some((w) => w.fields.includes("note"))) parts.push("note saved");
  const warn = plan.ambiguous.length > 0 ? ` Left unchanged because the day already has more than one entry: ${plan.ambiguous.join(", ")}. Fix those in the detailed forms.` : "";

  if (issues.length === 0) return { success: true, message: `Saved ${formatDate(day)}: ${parts.join(", ")}.${warn}${costNote}` };

  const head = saved.length > 0 ? `Saved ${formatDate(day)}: ${parts.join(", ")}.` : "Nothing new was saved.";
  const count = issues.length === 1 ? "1 entry was" : `${issues.length} entries were`;
  return {
    success: false,
    message: `${head}${warn}${costNote} ${count} not saved (marked red). What you typed is still there: correct it and press Save again.`,
    issues,
  };
}
