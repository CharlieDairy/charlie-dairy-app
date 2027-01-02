import { prisma } from "@/lib/prisma";
import { vendorBook, type BookLine } from "@/lib/vendorBook";
import { supplierFromRemark } from "@/lib/supplierNames";
import { isPartnerCategory } from "@/lib/accounting/cashClass";

// The supplier ledger is read straight from the Cash Book and the bills bought on credit: an entry belongs to a supplier
// when its "Paid to" name is the supplier's, so nothing is typed a second time.

export type VendorWithSpend = {
  id: string;
  name: string;
  phone: string | null;
  category: string | null;
  active: boolean;
  totalSpent: number;
  owed: number;
  txnCount: number;
  lastTxnDate: Date | null;
};

/** Every supplier with their ledger lines; `names` narrows it to those. Oldest first. */
export async function getBook(names?: string[]): Promise<BookLine[]> {
  const list = names ?? (await prisma.vendor.findMany({ select: { name: true } })).map((v) => v.name);
  if (list.length === 0) return [];
  const named = (field: "party" | "supplier") => list.map((n) => ({ [field]: { equals: n, mode: "insensitive" as const } }));
  const [bills, payments] = await Promise.all([
    prisma.pendingBill.findMany({ where: { OR: named("supplier") }, select: { id: true, date: true, supplier: true, category: true, description: true, amount: true } }),
    prisma.cashTransaction.findMany({
      where: { amountOut: { gt: 0 }, OR: named("party") },
      select: { id: true, entryNo: true, date: true, party: true, category: true, mode: true, remark: true, amountOut: true, billId: true },
    }),
  ]);
  return vendorBook(list, bills, payments.map((p) => ({ ...p, party: p.party ?? "" })));
}

/** One row per supplier, worked out from their ledger lines. */
export async function getVendorsWithSpend(lines: BookLine[]): Promise<VendorWithSpend[]> {
  const vendors = await prisma.vendor.findMany({ orderBy: { name: "asc" } });
  return vendors.map((v) => {
    const own = lines.filter((l) => l.supplier === v.name);
    const last = own.findLast((l) => l.paid > 0);
    return {
      id: v.id,
      name: v.name,
      phone: v.phone,
      category: v.category,
      active: v.active,
      totalSpent: own.reduce((n, l) => n + l.paid, 0),
      owed: own.reduce((n, l) => n + l.bill - l.paid, 0),
      txnCount: own.filter((l) => l.paid > 0).length,
      lastTxnDate: last ? new Date(`${last.date}T00:00:00.000Z`) : null,
    };
  });
}

/**
 * The "Paid to" name for a payment being saved. A name typed in is added to the suppliers if new, so it has a ledger.
 * Left empty, the remark is read for the name of a supplier already on the list.
 */
export async function payeeFor(typed: string | null, remark: string | null, category: string): Promise<string | null> {
  const name = typed ?? supplierFromRemark(remark, category);
  if (!name) return null;
  const known = await prisma.vendor.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select: { name: true } });
  if (known) return known.name;
  // salaries, partner money and transfers are not suppliers
  if (!typed) return null;
  if (!isPartnerCategory(category, "OUT") && !/salary|transfer|correction|cash sale|loan|investment/i.test(category)) {
    await prisma.vendor.upsert({ where: { name: typed }, update: {}, create: { name: typed } });
  }
  return typed;
}
