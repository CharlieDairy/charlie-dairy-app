import { prisma } from "@/lib/prisma";
import { CASH_BOOK_CAPITAL_FROM, capitalFromCash, loansFrom, type CapitalRow, type LoanRow } from "@/lib/partnerCapital";
import { IN_THE_CASH_REGISTER } from "@/lib/cashBooks";
import { LOAN_IN_CATEGORY, LOAN_OUT_CATEGORY } from "@/lib/money";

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

const LOAN_CATEGORIES = [LOAN_IN_CATEGORY, LOAN_OUT_CATEGORY];

/** Loan entries in the other cash books. Those books are the Admin's and are not counted in the accounts. */
const otherBookLoans = () =>
  prisma.cashBookEntry.findMany({
    where: { category: { in: LOAN_CATEGORIES }, book: { name: { notIn: IN_THE_CASH_REGISTER } } },
    include: { book: { select: { name: true } } },
  });

/** Money still owed on loans recorded outside the accounts (the Balance Sheet mentions it without counting it). */
export async function getLoansOutsideAccounts(): Promise<number> {
  const rows = await otherBookLoans();
  return rows.reduce((n, r) => n + r.amountIn - r.amountOut, 0);
}

/** Every partner loan: from the cash books in the accounts and, for the Admin, from the other cash books too. */
export async function getPartnerLoans({ otherBooks }: { otherBooks: boolean }): Promise<LoanRow[]> {
  const [cash, others, known] = await Promise.all([
    prisma.cashTransaction.findMany({
      where: { category: { in: LOAN_CATEGORIES } },
      select: { id: true, entryNo: true, date: true, party: true, category: true, remark: true, amountIn: true, amountOut: true, accountClass: true },
    }),
    otherBooks ? otherBookLoans() : Promise.resolve([]),
    getPartnerNames(),
  ]);
  return loansFrom(
    [
      ...cash.map((c) => ({ ...c, book: null })),
      ...others.map((e) => ({ id: e.id, entryNo: null, date: e.date, party: e.party, category: e.category, remark: e.remark, amountIn: e.amountIn, amountOut: e.amountOut, book: e.book.name })),
    ],
    known,
  );
}

export const capitalNet = (rows: CapitalRow[], venture?: string): number =>
  rows.reduce((n, r) => (venture && r.venture !== venture ? n : n + r.credit - r.debit), 0);
