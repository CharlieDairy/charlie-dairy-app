"use server";

import { payeeFor } from "@/lib/reports/vendorLedger";
import { formatDate } from "@/lib/format";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission, assertNotBackdated, runAction, type LiveUser } from "@/lib/access";
import { AccessError, ValidationError } from "@/lib/errors";
import { seesPartners } from "@/lib/modules";
import { optId, optText, reqDate, reqEnum, reqId, reqNum, reqText, optEnum, CASH_MODES } from "@/lib/validate";
import { cashStamp } from "@/lib/cashStamp";
import { repostFeedCosts } from "@/lib/feedCosting";
import { MILK_CASH_CATEGORY } from "@/lib/reports/pnl";
import { submitCash } from "@/app/entry/cash/actions";
import { recordSalaryPayment } from "@/app/admin/team/actions";
import {
  ANIMAL_SALE_CATEGORY, EXPENSE_CATEGORY, EXPENSE_KINDS, MONEY_PURPOSES, OTHER_IN_CATEGORY, PARTNER_CATEGORY,
  LOAN_IN_CATEGORY, LOAN_OUT_CATEGORY, PARTNER_PURPOSES, VET_CATEGORY, VET_KINDS, VET_LABEL, billRemaining, feedCashCategory, moneyRemark, ownChoice, parseTagList,
} from "@/lib/money";

export type FormState = { success: boolean; message: string } | undefined;

const DAY_MS = 86_400_000;
const PARTNER_ENTRY = "Money from or to a partner is entered by the Admin.";
const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

function refresh() {
  for (const p of [
    "/entry/bills", "/admin", "/admin/customers",
    "/admin/reports/cash-register", "/admin/reports/cashflow", "/admin/reports/pl",
    "/admin/reports/balance-sheet", "/admin/reports/expense-breakdown", "/admin/reports/animal-pnl",
  ]) revalidatePath(p);
}

/** One entry point for the Money screen. What the money was for decides what else is updated. */
export async function submitMoney(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(async () => {
    const user = await requirePermission("financial", "CREATE");
    const purpose = reqEnum(formData, "purpose", "What it was for", MONEY_PURPOSES);

    // Salary and milk money already have their own rules (payroll record, customer balance): use those as they are.
    if (purpose === "salary") {
      const result = await recordSalaryPayment(undefined, formData);
      if (result?.success) refresh();
      return result;
    }
    if (purpose === "milk") {
      const customer = reqText(formData, "customer", "Customer", { max: 100 });
      return viaCashEntry(formData, "IN", MILK_CASH_CATEGORY, customer, optText(formData, "note", "Note", { max: 500 }));
    }

    if (PARTNER_PURPOSES.includes(purpose)) {
      if (!seesPartners(user.role)) throw new AccessError(PARTNER_ENTRY);
      const partner = reqText(formData, "party", "Partner", { max: 100 });
      const direction = purpose === "partnerIn" || purpose === "loanIn" ? "IN" : "OUT";
      const category = purpose === "loanIn" ? LOAN_IN_CATEGORY : purpose === "loanOut" ? LOAN_OUT_CATEGORY : PARTNER_CATEGORY;
      return viaCashEntry(formData, direction, category, partner, optText(formData, "note", "Note", { max: 500 }));
    }
    if (purpose === "otherIn") {
      const category = handPicked(formData, "IN") ?? OTHER_IN_CATEGORY;
      return viaCashEntry(formData, "IN", category, optText(formData, "party", "From", { max: 100 }), reqText(formData, "note", "What it was for", { max: 500 }));
    }

    const date = reqDate(formData, "date", "Date");
    assertNotBackdated(date, user, "Date");
    const amount = reqNum(formData, "amount", "Amount", { positive: true });

    if (purpose === "animal") return sellAnimals(user, formData, date, amount);
    if (purpose === "feed") return buyFeed(user, formData, date, amount);
    if (purpose === "vet") return payVet(user, formData, date, amount);
    if (purpose === "bill") return payBill(user, formData, date, amount);

    const kind = reqEnum(formData, "expenseKind", "Kind of cost", EXPENSE_KINDS);
    const what = reqText(formData, "description", "What it was for", { max: 300 });
    const note = optText(formData, "note", "Note", { max: 300 });
    return spend(user, formData, date, amount, handPicked(formData, "OUT") ?? EXPENSE_CATEGORY[kind], moneyRemark(what, [], note));
  });
}

/** A category typed in place of the usual one. Categories that update another record must use their own choice. */
function handPicked(formData: FormData, direction: "IN" | "OUT"): string | null {
  const category = optText(formData, "category", "Category", { max: 100 });
  const choice = category ? ownChoice(category, direction) : null;
  if (choice) throw new ValidationError(`For "${category}" choose "${choice}" instead, so its other records are updated.`);
  return category;
}

/** The plain cases go through Cash Entry's own save, so the two screens can never behave differently. */
async function viaCashEntry(formData: FormData, direction: "IN" | "OUT", category: string, party: string | null, remark: string | null): Promise<FormState> {
  const fd = new FormData();
  for (const k of ["date", "amount", "mode", "customer"]) {
    const v = formData.get(k);
    if (typeof v === "string") fd.set(k, v);
  }
  fd.set("direction", direction);
  fd.set("category", category);
  if (party) fd.set("party", party);
  if (remark) fd.set("remark", remark);
  const result = await submitCash(undefined, fd);
  if (result?.success) refresh();
  return result;
}

const payLater = (formData: FormData) => formData.get("paid") === "later";
const payMode = (formData: FormData) => optEnum(formData, "mode", "Cash or bank", CASH_MODES) ?? "CASH";

/** Double-tap guard, as on Cash Entry. */
async function assertNotJustSaved(data: { date: Date; category: string; party: string | null; amountIn: number; amountOut: number }) {
  const twin = await prisma.cashTransaction.findFirst({ where: { ...data, createdAt: { gte: new Date(Date.now() - 120_000) } }, select: { id: true } });
  if (twin) throw new ValidationError("This looks identical to an entry saved moments ago, so it wasn't saved twice.");
}

async function assertBillNotJustSaved(data: { date: Date; category: string; supplier: string; amount: number }) {
  const twin = await prisma.pendingBill.findFirst({ where: { ...data, createdAt: { gte: new Date(Date.now() - 120_000) } }, select: { id: true } });
  if (twin) throw new ValidationError("This looks identical to a bill saved moments ago, so it wasn't saved twice.");
}

/** A cost: paid now it goes into the Cash Register, bought on credit it becomes a bill to pay. */
async function spend(user: LiveUser, formData: FormData, date: Date, amount: number, category: string, remark: string | null): Promise<FormState> {
  const party = await payeeFor(optText(formData, "party", "Paid to", { max: 100 }), remark, category);
  if (payLater(formData)) {
    if (!party) throw new ValidationError("Say who is owed, so the bill can be paid later.");
    await assertBillNotJustSaved({ date, category, supplier: party, amount });
    await prisma.pendingBill.create({ data: { date, supplier: party, category, description: remark, amount, enteredBy: user.name } });
    refresh();
    return { success: true, message: `Bill of ${rs(amount)} to ${party} saved as not yet paid.` };
  }
  await assertNotJustSaved({ date, category, party, amountIn: 0, amountOut: amount });
  await prisma.cashTransaction.create({ data: { date, category, party, remark, mode: payMode(formData), amountOut: amount, ...cashStamp(user) } });
  refresh();
  return { success: true, message: `Paid ${rs(amount)} saved.` };
}

/** Animals named by tag must exist: a mistyped tag would put the money on the wrong animal, or on none. */
async function findByTags(tags: string[]) {
  if (tags.length === 0) return [];
  const cows = await prisma.cow.findMany({
    where: { OR: tags.map((t) => ({ tag: { equals: t, mode: "insensitive" as const } })) },
    select: { id: true, tag: true, status: true },
  });
  const known = new Set(cows.map((c) => c.tag.trim().toUpperCase()));
  const missing = tags.filter((t) => !known.has(t));
  if (missing.length) throw new ValidationError(`There is no animal with tag ${missing.join(", ")}. Check the number.`);
  return cows;
}

async function sellAnimals(user: LiveUser, formData: FormData, date: Date, amount: number): Promise<FormState> {
  const kind = reqEnum(formData, "animalKind", "Cow or calf", ["cow", "calf"] as const);
  const tags = parseTagList(optText(formData, "tags", "Tags", { max: 200 }));
  const party = optText(formData, "party", "Buyer", { max: 100 });
  const note = optText(formData, "note", "Note", { max: 300 });
  const markSold = formData.get("markSold") === "on" && tags.length > 0;
  if (markSold) await requirePermission("herd", "EDIT");
  const cows = await findByTags(tags);

  const category = ANIMAL_SALE_CATEGORY[kind];
  await assertNotJustSaved({ date, category, party, amountIn: amount, amountOut: 0 });
  const onFarm = markSold ? cows.filter((c) => c.status !== "SOLD" && c.status !== "DEAD") : [];
  await prisma.$transaction(async (tx) => {
    await tx.cashTransaction.create({
      data: { date, category, party, remark: moneyRemark(kind === "cow" ? "Cow sale" : "Calf sale", tags, note), mode: payMode(formData), amountIn: amount, ...cashStamp(user) },
    });
    for (const c of onFarm) {
      const changed = await tx.cow.updateMany({ where: { id: c.id, status: { notIn: ["SOLD", "DEAD"] } }, data: { status: "SOLD", expectedCalving: null, dryDate: null } });
      if (changed.count) await tx.cowMovement.create({ data: { cowId: c.id, date, location: "Sold", notes: note, enteredBy: user.name } });
    }
  });

  refresh();
  revalidatePath("/admin/cows");
  revalidatePath("/entry/animal");
  const marked = onFarm.length ? ` Tag ${onFarm.map((c) => c.tag).join(", ")} marked as sold.` : "";
  return { success: true, message: `Received ${rs(amount)} saved.${marked}` };
}

async function buyFeed(user: LiveUser, formData: FormData, date: Date, amount: number): Promise<FormState> {
  await requirePermission("feed", "CREATE");
  const delivery = reqText(formData, "delivery", "Which delivery", { max: 64 });
  const note = optText(formData, "note", "Note", { max: 300 });
  const party = await payeeFor(optText(formData, "party", "Supplier", { max: 100 }), note, "Opex Feed");
  const later = payLater(formData);
  if (later && !party) throw new ValidationError("Say who is owed, so the bill can be paid later.");

  // Either stock that arrives with this entry, or a delivery already in stock (typed on the Day Sheet) being paid for.
  let existing: { id: string; feedType: string; quantity: number; rate: number | null } | null = null;
  let feedName: string;
  let quantity: number;
  if (delivery === "new") {
    feedName = reqText(formData, "feedType", "Feed", { max: 100 });
    quantity = reqNum(formData, "quantity", "Quantity received", { positive: true, max: 10_000_000 });
  } else {
    const id = reqId(formData, "delivery", "Which delivery");
    const row = await prisma.feedTransaction.findUnique({ where: { id }, select: { id: true, feedType: true, quantity: true, rate: true, direction: true, cashTransactionId: true, billId: true } });
    if (!row || row.direction !== "IN" || row.cashTransactionId || row.billId) {
      throw new ValidationError("That delivery has changed or is already paid for. Refresh the page and choose again.");
    }
    existing = row;
    feedName = row.feedType;
    quantity = row.quantity;
  }

  const item = await prisma.feedItem.findFirst({ where: { name: { equals: feedName, mode: "insensitive" } }, select: { name: true, unit: true, category: true, active: true } });
  if (!item || (!existing && !item.active)) throw new ValidationError("Pick a feed from the list. New feeds are added in Feed List.");
  const feedType = existing ? existing.feedType : item.name;
  const rate = Math.round((amount / quantity) * 10_000) / 10_000;
  const category = feedCashCategory(item.name, item.category);
  const remark = moneyRemark(`${feedType} ${quantity.toLocaleString("en-PK")} ${item.unit}`, [], note);

  if (!existing && formData.get("second") !== "on") {
    const twin = await prisma.feedTransaction.findFirst({
      where: { feedType, direction: "IN", quantity, date: { gte: new Date(date.getTime() - 3 * DAY_MS), lte: new Date(date.getTime() + 3 * DAY_MS) } },
      select: { date: true },
    });
    if (twin) {
      throw new ValidationError(`Stock already has ${quantity} ${item.unit} of ${feedType} received on ${formatDate(twin.date)}. If this payment is for it, choose it under "Which delivery". If it is a second delivery, tick the second-delivery box.`);
    }
  }
  if (later) await assertBillNotJustSaved({ date, category, supplier: party!, amount });
  else await assertNotJustSaved({ date, category, party, amountIn: 0, amountOut: amount });

  await prisma.$transaction(async (tx) => {
    const link: { cashTransactionId?: string; billId?: string } = {};
    if (later) {
      link.billId = (await tx.pendingBill.create({ data: { date, supplier: party!, category, description: remark, amount, enteredBy: user.name }, select: { id: true } })).id;
    } else {
      link.cashTransactionId = (await tx.cashTransaction.create({ data: { date, category, party, remark, mode: payMode(formData), amountOut: amount, ...cashStamp(user) }, select: { id: true } })).id;
    }
    if (existing) {
      // A delivery typed without a price takes it from what was paid.
      const changed = await tx.feedTransaction.updateMany({
        where: { id: existing.id, cashTransactionId: null, billId: null },
        data: { ...link, ...(existing.rate ? {} : { rate }) },
      });
      if (changed.count === 0) throw new ValidationError("That delivery was just paid for by another entry. Nothing was saved.");
    } else {
      await tx.feedTransaction.create({ data: { date, feedType, direction: "IN", quantity, rate, enteredBy: user.name, ...link } });
    }
  });
  if (!existing || !existing.rate) await repostFeedCosts([feedType], user.name);

  refresh();
  revalidatePath("/admin/reports/feed");
  revalidatePath("/entry/feed");
  const stock = existing ? "Matched to the delivery already in stock." : `${quantity} ${item.unit} of ${feedType} added to stock.`;
  return { success: true, message: `${later ? `Bill of ${rs(amount)} saved as not yet paid.` : `Paid ${rs(amount)} saved.`} ${stock}` };
}

async function payVet(user: LiveUser, formData: FormData, date: Date, amount: number): Promise<FormState> {
  const kind = reqEnum(formData, "vetKind", "A.I., vet or medicine", VET_KINDS);
  const tags = parseTagList(optText(formData, "tags", "Tags", { max: 200 }));
  const note = optText(formData, "note", "Note", { max: 300 });
  await findByTags(tags);

  // Optionally the medicine bought also goes into medicine stock.
  const medicineDefId = kind === "medicine" || kind === "vaccine" ? optId(formData, "medicineDefId", "Medicine") : null;
  let stock: { medicineDefId: string; quantity: number } | null = null;
  if (!medicineDefId && optText(formData, "medicineQty", "Medicine quantity", { max: 20 })) {
    throw new ValidationError('Choose the medicine under "Add to medicine stock", or clear the quantity.');
  }
  if (medicineDefId) {
    await requirePermission("health", "CREATE");
    const quantity = reqNum(formData, "medicineQty", "Medicine quantity", { positive: true, max: 1_000_000 });
    const medicine = await prisma.medicineDef.findUnique({ where: { id: medicineDefId }, select: { id: true } });
    if (!medicine) throw new ValidationError("Medicine not found.");
    stock = { medicineDefId, quantity };
  }

  const result = await spend(user, formData, date, amount, VET_CATEGORY[kind], moneyRemark(VET_LABEL[kind], tags, note));
  if (result?.success && stock) {
    await prisma.medicineStockTransaction.create({ data: { ...stock, date, direction: "IN", cost: amount, enteredBy: user.name } });
    revalidatePath("/admin/health/medicines/stock");
    return { success: true, message: `${result.message} Medicine added to stock.` };
  }
  return result;
}

async function payBill(user: LiveUser, formData: FormData, date: Date, amount: number): Promise<FormState> {
  const id = reqId(formData, "billId", "Bill");
  const note = optText(formData, "note", "Note", { max: 300 });
  const bill = await prisma.pendingBill.findUnique({ where: { id }, include: { payments: { select: { amountOut: true } } } });
  if (!bill) throw new ValidationError("That bill no longer exists. Refresh the page.");
  const left = billRemaining(bill.amount, bill.payments);
  if (left === 0) throw new ValidationError("That bill is already paid.");
  if (amount > left + 0.5) throw new ValidationError(`Only ${rs(left)} is still owed on this bill.`);

  const twin = await prisma.cashTransaction.findFirst({ where: { billId: id, date, amountOut: amount, createdAt: { gte: new Date(Date.now() - 120_000) } }, select: { id: true } });
  if (twin) throw new ValidationError("This payment was just recorded, so it wasn't saved twice.");

  await prisma.cashTransaction.create({
    data: {
      date, category: bill.category, party: bill.supplier, mode: payMode(formData), amountOut: amount, billId: id, ...cashStamp(user),
      remark: moneyRemark(`Bill of ${formatDate(bill.date)}`, [], [bill.description, note].filter(Boolean).join(" · ") || null),
    },
  });
  refresh();
  const still = billRemaining(bill.amount, [...bill.payments, { amountOut: amount }]);
  return { success: true, message: `Paid ${rs(amount)} to ${bill.supplier}. ${still ? `${rs(still)} is still owed.` : "The bill is now paid in full."}` };
}
