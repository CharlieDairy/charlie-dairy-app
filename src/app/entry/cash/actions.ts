"use server";

import { payeeFor } from "@/lib/reports/vendorLedger";
import { prisma } from "@/lib/prisma";
import { requireAccess, requirePermission, assertNotBackdated, runAction } from "@/lib/access";
import { reqDate, reqEnum, reqId, reqNum, reqText, optEnum, optText, CASH_MODES, DIRECTIONS } from "@/lib/validate";
import { OVERRIDE_CLASSES, classifyCash, isPartnerCategory, isPartnerMoney } from "@/lib/accounting/cashClass";
import { seesPartners } from "@/lib/modules";
import { AccessError, ValidationError } from "@/lib/errors";
import { cashStamp } from "@/lib/cashStamp";
import { getMilkSalesCutover, MILK_CASH_CATEGORY } from "@/lib/reports/pnl";
import { revalidatePath } from "next/cache";
import { deleteOrRequest } from "@/lib/deletionApproval";

export type FormState = { success: boolean; message: string } | undefined;

const OWNER_ONLY = "This is an owner transfer. Only the Admin can change it.";
const PARTNER_ENTRY = "Money from or to a partner is entered by the Admin.";

function refresh() {
  revalidatePath("/entry/cash");
  revalidatePath("/admin/reports/expense-breakdown");
  revalidatePath("/admin/reports/balance-sheet");
  revalidatePath("/admin/reports/cash-register");
  revalidatePath("/admin/reports/cashflow");
  revalidatePath("/admin/reports/pl");
  revalidatePath("/admin");
}

export async function submitCash(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(() => submitCashImpl(formData));
}

async function submitCashImpl(formData: FormData): Promise<FormState> {
  const user = await requirePermission("financial", "CREATE");

  const date = reqDate(formData, "date", "Date");
  assertNotBackdated(date, user, "Date");
  const direction = reqEnum(formData, "direction", "Direction", DIRECTIONS); // "IN" | "OUT"
  const amount = reqNum(formData, "amount", "Amount", { positive: true });
  const category = reqText(formData, "category", "Category", { max: 100 });
  const mode = optEnum(formData, "mode", "Mode", CASH_MODES) ?? "CASH";
  const remark = optText(formData, "remark", "Remark", { max: 500 });
  // a payment is filed under its supplier's ledger, by the name typed or the one the remark gives
  const typed = optText(formData, "party", "Party", { max: 100 });
  const party = direction === "OUT" ? await payeeFor(typed, remark, category) : typed;

  const amountIn = direction === "IN" ? amount : 0;
  const amountOut = direction === "OUT" ? amount : 0;
  if (!seesPartners(user.role) && isPartnerCategory(category, direction)) throw new AccessError(PARTNER_ENTRY);

  // Double-tap / double-submit guard.
  const duplicate = await prisma.cashTransaction.findFirst({
    where: { date, category, party, mode, amountIn, amountOut, createdAt: { gte: new Date(Date.now() - 120_000) } },
    select: { id: true },
  });
  if (duplicate) {
    throw new ValidationError("This looks identical to an entry saved moments ago, so it wasn't saved twice.");
  }

  // A milk-sale receipt belongs to a customer: record it as that customer's payment (same transaction, one
  // cash row) so balances and AR stay right. Older months, before itemized sales began, don't need it.
  const isMilkReceipt = direction === "IN" && category.trim().toLowerCase() === MILK_CASH_CATEGORY.toLowerCase();
  const cutover = isMilkReceipt ? await getMilkSalesCutover() : null;
  if (isMilkReceipt && cutover && date >= cutover) {
    const typed = reqText(formData, "customer", "Customer", { max: 100 });
    const customer = await prisma.customer.findFirst({ where: { name: { equals: typed, mode: "insensitive" } }, select: { name: true } });
    if (!customer) throw new ValidationError("Select a registered customer for this milk receipt.");
    await prisma.$transaction(async (tx) => {
      const cashTx = await tx.cashTransaction.create({
        data: { date, category, party: customer.name, remark, mode, amountIn, amountOut, ...cashStamp(user) },
      });
      await tx.customerPayment.create({
        data: { buyer: customer.name, date, amount: amountIn, mode, notes: remark, cashTransactionId: cashTx.id, enteredBy: user.name },
      });
    });
    refresh();
    revalidatePath("/admin/reports/milk-sales");
    revalidatePath("/admin/customers");
    revalidatePath("/admin/reports/ar-aging");
    return { success: true, message: `Cash entry saved and recorded as a payment from ${customer.name}.` };
  }

  await prisma.cashTransaction.create({
    data: { date, category, party, remark, mode, amountIn, amountOut, ...cashStamp(user) },
  });

  refresh();
  return { success: true, message: "Cash entry saved." };
}

export async function updateCashEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(() => updateCashEntryImpl(formData));
}

async function updateCashEntryImpl(formData: FormData): Promise<FormState> {
  const user = await requirePermission("financial", "EDIT");
  const id = reqId(formData, "id", "Entry");
  const date = reqDate(formData, "date", "Date");
  const direction = reqEnum(formData, "direction", "Direction", DIRECTIONS);
  const amount = reqNum(formData, "amount", "Amount", { positive: true });
  const category = reqText(formData, "category", "Category", { max: 100 });
  const mode = optEnum(formData, "mode", "Mode", CASH_MODES) ?? "CASH";
  const remark = optText(formData, "remark", "Remark", { max: 500 });
  const party = optText(formData, "party", "Party", { max: 100 });
  const timeRaw = optText(formData, "time", "Time", { max: 8 });
  if (timeRaw && !/^\d{2}:\d{2}(:\d{2})?$/.test(timeRaw)) throw new ValidationError("Time must look like 17:35.");
  const time = timeRaw ? (timeRaw.length === 5 ? `${timeRaw}:00` : timeRaw) : null;

  const existing = await prisma.cashTransaction.findUnique({ where: { id } });
  if (!existing) return { success: false, message: "Entry not found." };
  if (!seesPartners(user.role) && isPartnerMoney(classifyCash(existing))) throw new AccessError(OWNER_ONLY);
  if (!seesPartners(user.role) && isPartnerCategory(category, direction)) throw new AccessError(PARTNER_ENTRY);
  if (existing.billId && direction !== "OUT") throw new ValidationError("This entry pays a bill, so it has to stay money paid out.");

  const amountIn = direction === "IN" ? amount : 0;
  const amountOut = direction === "OUT" ? amount : 0;

  // A receipt/salary payment creates a linked CashTransaction (see
  // CustomerPayment/SalaryPayment in schema.prisma) so it shows up in Cash
  // Flow immediately. Editing only the cash row here would let the ledger
  // disagree with the receivable/payroll record it came from -- keep the
  // linked amount/date/mode in sync in the same transaction.
  const [linkedPayment, linkedSalary] = await Promise.all([
    prisma.customerPayment.findUnique({ where: { cashTransactionId: id } }),
    prisma.salaryPayment.findUnique({ where: { cashTransactionId: id } }),
  ]);

  // Only an Admin can set how an entry is counted in the books; "" puts it back to automatic.
  const classRaw = formData.get("accountClass");
  const classChange =
    user.role === "ADMIN" && typeof classRaw === "string"
      ? classRaw === ""
        ? { accountClass: null }
        : (OVERRIDE_CLASSES as readonly string[]).includes(classRaw)
          ? { accountClass: classRaw as (typeof OVERRIDE_CLASSES)[number] }
          : null
      : null;
  if (user.role === "ADMIN" && typeof classRaw === "string" && classRaw !== "" && !classChange) {
    throw new ValidationError("That accounting class isn't one of the allowed choices.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.cashTransaction.update({
      where: { id },
      data: { date, category, party, remark, mode, amountIn, amountOut, ...(time ? { time } : {}), updatedById: user.id, updatedAt: new Date(), ...(classChange ?? {}) },
    });
    if (linkedPayment) {
      await tx.customerPayment.update({ where: { id: linkedPayment.id }, data: { date, amount, mode } });
    }
    if (linkedSalary) {
      await tx.salaryPayment.update({ where: { id: linkedSalary.id }, data: { date, amount, mode } });
    }
  });

  refresh();
  const linkNote = linkedPayment
    ? ` Linked customer payment updated to match.`
    : linkedSalary
      ? ` Linked salary payment updated to match.`
      : "";
  return { success: true, message: `Cash entry updated.${linkNote}` };
}

export async function deleteCashEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(() => deleteCashEntryImpl(formData));
}

async function deleteCashEntryImpl(formData: FormData): Promise<FormState> {
  const user = await requirePermission("financial", "DELETE");
  const id = reqId(formData, "id", "Entry");
  // The Admin deletes now; the farm manager sends a request the Admin must approve (lib/deletionApproval.ts). The check that
  // a linked customer or salary payment is deleted first lives there too.
  const existing = await prisma.cashTransaction.findUnique({ where: { id } });
  if (existing && !seesPartners(user.role) && isPartnerMoney(classifyCash(existing))) throw new AccessError(OWNER_ONLY);
  return deleteOrRequest(user, "CASH", id);
}

export type BulkDeleteState = { success: boolean; message: string } | undefined;

// Bulk delete is Admin-only -- same conservative pattern as Capital Ledger's
// bulk delete: a cash transaction has no dependent-record guard to fall
// back on, so the stricter role check is the only thing standing between a
// Financial-only user and wiping many rows at once.
export async function deleteCashEntries(_prev: BulkDeleteState, formData: FormData): Promise<BulkDeleteState> {
  return runAction(() => deleteCashEntriesImpl(formData));
}

async function deleteCashEntriesImpl(formData: FormData): Promise<BulkDeleteState> {
  await requirePermission("financial", "DELETE");
  await requireAccess({ admin: true });

  const ids = formData.getAll("entryIds") as string[];
  if (ids.length === 0) return { success: false, message: "No entries selected." };

  // Same guard as the single-row delete: skip anything linked to a customer
  // or salary payment rather than silently orphaning it (the FK is SET
  // NULL, not RESTRICT).
  const [linkedPayments, linkedSalaries] = await Promise.all([
    prisma.customerPayment.findMany({ where: { cashTransactionId: { in: ids } }, select: { cashTransactionId: true } }),
    prisma.salaryPayment.findMany({ where: { cashTransactionId: { in: ids } }, select: { cashTransactionId: true } }),
  ]);
  const linkedIds = new Set([...linkedPayments, ...linkedSalaries].map((r) => r.cashTransactionId));
  const deletableIds = ids.filter((id) => !linkedIds.has(id));

  const { count } = deletableIds.length > 0
    ? await prisma.cashTransaction.deleteMany({ where: { id: { in: deletableIds } } })
    : { count: 0 };

  refresh();
  const skippedNote = linkedIds.size > 0
    ? ` ${linkedIds.size} skipped — linked to a customer/salary payment; delete those first.`
    : "";
  return { success: true, message: `Deleted ${count} entr${count === 1 ? "y" : "ies"}.${skippedNote}` };
}
