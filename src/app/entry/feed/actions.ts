"use server";

import { formatDate } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { requireAccess, requirePermission, runAction } from "@/lib/access";
import { ValidationError } from "@/lib/errors";
import { reqDate, reqEnum, reqId, reqNum, reqText, optNum, optText, DIRECTIONS } from "@/lib/validate";
import { revalidatePath } from "next/cache";
import { repostFeedCosts } from "@/lib/feedCosting";
import { assertStockHolds } from "@/lib/feedStockGuard";
import { deleteOrRequest } from "@/lib/deletionApproval";

export type FormState = { success: boolean; message: string } | undefined;

// ---------------------------------------------------------------------------
// Corrections to feed history. The Admin and the farm manager can edit one entry; deleting one needs the Admin's approval
// when the farm manager asks. Deleting a ticked selection, or everything for one feed in a date range, is Admin-only.
// Every change is written to the Audit Log automatically.
// ---------------------------------------------------------------------------

function refreshFeed() {
  revalidatePath("/entry/feed");
  revalidatePath("/admin/reports/feed");
  revalidatePath("/admin");
}

export async function updateFeedTransaction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(() => updateFeedTransactionImpl(formData));
}

async function updateFeedTransactionImpl(formData: FormData): Promise<FormState> {
  const admin = await requirePermission("feed", "EDIT"); // the Admin and the farm manager (Editor)
  const id = reqId(formData, "id", "Feed entry");
  const date = reqDate(formData, "date", "Date");
  const requested = reqText(formData, "feedType", "Feed", { max: 100 });
  const direction = reqEnum(formData, "direction", "Direction", DIRECTIONS);
  const quantity = reqNum(formData, "quantity", "Quantity", { positive: true, max: 10_000_000 });
  const rate = optNum(formData, "rate", "Rate", { max: 1_000_000 });
  const notes = optText(formData, "notes", "Notes", { max: 300 });

  const existing = await prisma.feedTransaction.findUnique({ where: { id }, select: { id: true, feedType: true, direction: true, rate: true } });
  if (!existing) return { success: false, message: "That entry no longer exists. Refresh the page." };

  const item = await prisma.feedItem.findFirst({
    where: { name: { equals: requested, mode: "insensitive" } },
    select: { name: true },
  });
  if (!item) throw new ValidationError("Pick a feed from the list. New feeds are added in Feed Master.");

  // No issue without stock, also when an Admin edits: the changed entry (and every later issue) must still be covered.
  const edited = { id, date, direction, quantity };
  if (item.name === existing.feedType) {
    await assertStockHolds(item.name, (before) => before.map((t) => (t.id === id ? edited : t)), direction === "OUT" ? "issue" : "removal");
  } else {
    await assertStockHolds(existing.feedType, (before) => before.filter((t) => t.id !== id), "removal");
    await assertStockHolds(item.name, (before) => [...before, edited], "issue");
  }

  // A receipt's rate is the cost of that layer of stock. An issue's cost is not typed: it is worked out first-in,
  // first-out, so an issue keeps whatever old rate it had (used only where a purchase has no rate) and cost is recalculated.
  const keepRate = direction === "OUT" ? (existing.direction === "OUT" ? existing.rate : null) : rate;
  await prisma.feedTransaction.update({
    where: { id },
    data: { date, feedType: item.name, direction, quantity, rate: keepRate, cost: null, notes },
  });
  await repostFeedCosts([existing.feedType, item.name], admin.name);
  refreshFeed();
  return { success: true, message: "Entry updated and feed costs recalculated." };
}

export async function deleteFeedTransaction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(() => deleteFeedTransactionImpl(formData));
}

async function deleteFeedTransactionImpl(formData: FormData): Promise<FormState> {
  const user = await requirePermission("feed", "DELETE");
  const id = reqId(formData, "id", "Feed entry");
  // The Admin deletes now; the farm manager sends a request the Admin must approve (lib/deletionApproval.ts). The stock rule
  // (a purchase that was already used cannot be removed) is checked there, before a request is made and again on approval.
  return deleteOrRequest(user, "FEED", id);
}

export async function deleteFeedTransactions(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(() => deleteFeedTransactionsImpl(formData));
}

async function deleteFeedTransactionsImpl(formData: FormData): Promise<FormState> {
  const admin = await requireAccess({ admin: true });
  const ids = (formData.getAll("entryIds") as string[]).filter((v) => typeof v === "string" && v.length > 0);
  if (ids.length === 0) return { success: false, message: "No entries selected." };
  const feeds = await prisma.feedTransaction.findMany({ where: { id: { in: ids } }, select: { feedType: true }, distinct: ["feedType"] });
  const gone = new Set(ids);
  for (const f of feeds) await assertStockHolds(f.feedType, (before) => before.filter((t) => !gone.has(t.id)), "removal");
  const { count } = await prisma.feedTransaction.deleteMany({ where: { id: { in: ids } } });
  await repostFeedCosts(feeds.map((f) => f.feedType), admin.name);
  refreshFeed();
  return { success: true, message: `Deleted ${count} entr${count === 1 ? "y" : "ies"}.` };
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

// "Delete all" = every entry of ONE feed between two dates (the feed and
// period currently on screen). Deliberately not "the whole table" in one
// click: the scope is always the feed + range the Admin is looking at.
export async function deleteAllFeedTransactions(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(() => deleteAllFeedTransactionsImpl(formData));
}

async function deleteAllFeedTransactionsImpl(formData: FormData): Promise<FormState> {
  const admin = await requireAccess({ admin: true });
  const feedType = reqText(formData, "feedType", "Feed", { max: 100 });
  const from = reqText(formData, "from", "From date", { max: 10 });
  const to = reqText(formData, "to", "To date", { max: 10 });
  if (!DAY_KEY.test(from) || !DAY_KEY.test(to)) throw new ValidationError("Dates must be YYYY-MM-DD.");
  const lo = new Date(`${from}T00:00:00.000Z`).getTime();
  const hi = new Date(`${to}T00:00:00.000Z`).getTime();
  await assertStockHolds(feedType, (before) => before.filter((t) => t.date.getTime() < lo || t.date.getTime() > hi), "removal");
  const { count } = await prisma.feedTransaction.deleteMany({
    where: { feedType, date: { gte: new Date(`${from}T00:00:00.000Z`), lte: new Date(`${to}T00:00:00.000Z`) } },
  });
  await repostFeedCosts([feedType], admin.name);
  refreshFeed();
  return { success: true, message: `Deleted ${count} ${feedType} entr${count === 1 ? "y" : "ies"} from ${formatDate(from)} to ${formatDate(to)}.` };
}