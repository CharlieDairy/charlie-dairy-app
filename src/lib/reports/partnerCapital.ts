import { prisma } from "@/lib/prisma";
import { CASH_BOOK_CAPITAL_FROM, capitalFromCash, type CapitalRow } from "@/lib/partnerCapital";

/** The partners already on the ledger, for the Cash Book's partner list and for matching names. */
export async function getPartnerNames(): Promise<string[]> {
  const rows = await prisma.capitalEntry.findMany({ select: { partner: true }, distinct: ["partner"] });
  return rows.map((r) => r.partner).sort();
}

/** The whole Partner Capital ledger, oldest first: the loaded history and the partner money in the cash books. */
export async function getCapitalRows(): Promise<CapitalRow[]> {
  const [history, cash, known] = await Promise.all([
    prisma.capitalEntry.findMany(),
    prisma.cashTransaction.findMany({
      where: { date: { gte: CASH_BOOK_CAPITAL_FROM } },
      select: { id: true, entryNo: true, date: true, party: true, category: true, remark: true, amountIn: true, amountOut: true, accountClass: true },
    }),
    getPartnerNames(),
  ]);
  const old: CapitalRow[] = history.map((e) => ({
    id: e.id, date: e.date, partner: e.partner, description: e.description, venture: e.venture, credit: e.credit, debit: e.debit, cashEntryNo: null,
  }));
  return [...old, ...capitalFromCash(cash, known)].sort((a, b) => a.date.getTime() - b.date.getTime());
}

export const capitalNet = (rows: CapitalRow[], venture?: string): number =>
  rows.reduce((n, r) => (venture && r.venture !== venture ? n : n + r.credit - r.debit), 0);
