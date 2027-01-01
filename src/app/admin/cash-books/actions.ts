"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { requireAccess, runAction } from "@/lib/access";
import { optText, reqDate, reqEnum, reqId, reqNum } from "@/lib/validate";

// The Cash Books are the Admin's alone: several hold partner money.

export type FormState = { success: boolean; message: string } | undefined;

const gone: FormState = { success: false, message: "That entry no longer exists. Refresh the page." };

function readEntry(formData: FormData) {
  const direction = reqEnum(formData, "direction", "Cash In or Cash Out", ["IN", "OUT"] as const);
  const value = reqNum(formData, "amount", "Amount", { positive: true, max: 1_000_000_000 });
  return {
    day: reqDate(formData, "date", "Date"),
    remark: optText(formData, "remark", "Remark", { max: 2000 }) ?? "",
    party: optText(formData, "party", "Party", { max: 100 }),
    category: optText(formData, "category", "Category", { max: 100 }),
    mode: optText(formData, "mode", "Mode", { max: 30 }),
    project: optText(formData, "project", "Project or land", { max: 60 }),
    amountIn: direction === "IN" ? value : 0,
    amountOut: direction === "OUT" ? value : 0,
  };
}

/** The chosen day, at the given clock time. */
const at = (day: Date, clock: Date) =>
  new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), clock.getUTCHours(), clock.getUTCMinutes()));

function refresh() {
  revalidatePath("/admin/reports/cash-register");
}

export async function addCashBookEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(async () => {
    const user = await requireAccess({ admin: true });
    const bookId = reqId(formData, "bookId", "Cash book");
    const { day, ...data } = readEntry(formData);
    const last = await prisma.cashBookEntry.aggregate({ where: { bookId }, _max: { seq: true } });
    // farm time, so the entry sits in the order it was made
    const clock = new Date(Date.now() + 5 * 3_600_000);
    await prisma.cashBookEntry.create({ data: { ...data, bookId, date: at(day, clock), seq: (last._max.seq ?? 0) + 1, enteredBy: user.name } });
    refresh();
    return { success: true, message: "Entry added." };
  });
}

export async function updateCashBookEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(async () => {
    await requireAccess({ admin: true });
    const id = reqId(formData, "id", "Entry");
    const { day, ...data } = readEntry(formData);
    const existing = await prisma.cashBookEntry.findUnique({ where: { id } });
    if (!existing) return gone;
    const typed = /^([01]\d|2[0-3]):([0-5]\d)/.exec(optText(formData, "time", "Time", { max: 8 }) ?? "");
    const clock = typed ? new Date(Date.UTC(2000, 0, 1, Number(typed[1]), Number(typed[2]))) : existing.date;
    await prisma.cashBookEntry.update({ where: { id }, data: { ...data, date: at(day, clock) } });
    refresh();
    return { success: true, message: "Entry saved." };
  });
}

export async function deleteCashBookEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(async () => {
    await requireAccess({ admin: true });
    const id = reqId(formData, "id", "Entry");
    const existing = await prisma.cashBookEntry.findUnique({ where: { id } });
    if (!existing) return gone;
    await prisma.cashBookEntry.delete({ where: { id } });
    refresh();
    return { success: true, message: "Entry deleted." };
  });
}

export async function deleteCashBookEntries(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(async () => {
    await requireAccess({ admin: true });
    const ids = formData.getAll("entryIds").filter((v): v is string => typeof v === "string" && v !== "");
    const rows = await prisma.cashBookEntry.findMany({ where: { id: { in: ids } }, select: { id: true } });
    if (rows.length === 0) return { success: false, message: "Select at least one entry." };
    // one at a time, so that every deletion is written to the change history
    for (const r of rows) await prisma.cashBookEntry.delete({ where: { id: r.id } });
    refresh();
    return { success: true, message: `${rows.length} deleted.` };
  });
}
