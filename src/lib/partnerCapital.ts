// Partner money is typed in one place, the Cash Book. The Partner Capital ledger is that money plus the older history
// that was loaded into the ledger, which runs up to 30 September 2026.
import { classifyCash, isPartnerCapital, isPartnerLoan, type ClassifiableRow } from "@/lib/accounting/cashClass";

/** From this date the ledger is filled from the cash books; before it, from the loaded history. Never both. */
export const CASH_BOOK_CAPITAL_FROM = new Date("2026-10-01T00:00:00.000Z");

export const PARTNER_NOT_NAMED = "Not named";

export type CapitalRow = {
  id: string;
  date: Date;
  partner: string;
  description: string;
  venture: string | null;
  credit: number;
  debit: number;
  /** Set when the row is a Cash Book entry: it is changed there, not in the ledger. */
  cashEntryNo: number | null;
};

export type CashCapitalSource = ClassifiableRow & { id: string; entryNo: number; date: Date; party: string | null };

const words = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

/** The ledger's spelling of the partner: from the name typed on the entry, else from the only partner the remark names. */
export function partnerName(party: string | null, remark: string | null | undefined, known: string[]): string {
  const namedIn = (text: string) => known.filter((k) => words(text).includes(words(k)));
  const typed = party?.trim();
  if (typed) {
    const matches = namedIn(typed);
    return matches.length === 1 ? matches[0] : typed;
  }
  const matches = namedIn(remark ?? "");
  return matches.length === 1 ? matches[0] : PARTNER_NOT_NAMED;
}

/** The ledger rows that come from the cash books: partner capital (loans are not capital) dated from the start date above. */
export function capitalFromCash(rows: CashCapitalSource[], known: string[]): CapitalRow[] {
  return rows
    .filter((r) => r.date >= CASH_BOOK_CAPITAL_FROM && isPartnerCapital(classifyCash(r)))
    .map((r) => ({
      id: r.id,
      date: r.date,
      partner: partnerName(r.party, r.remark, known),
      description: r.remark?.replace(/\s+/g, " ").trim() || (r.amountIn > 0 ? "From a partner" : "To a partner"),
      venture: "Dairy",
      credit: r.amountIn,
      debit: r.amountOut,
      cashEntryNo: r.entryNo,
    }));
}

/** `book` is set for an entry in one of the other cash books, which are outside the accounts. */
export type LoanSource = ClassifiableRow & { id: string; entryNo: number | null; date: Date; party: string | null; book: string | null };

export type LoanRow = { id: string; date: Date; lender: string; description: string; lent: number; repaid: number; cashEntryNo: number | null; book: string | null };

/** Money partners lent the farm and what was paid back, oldest first. */
export function loansFrom(rows: LoanSource[], known: string[]): LoanRow[] {
  return rows
    .filter((r) => isPartnerLoan(classifyCash(r)))
    .map((r) => ({
      id: r.id,
      date: r.date,
      lender: partnerName(r.party, r.remark, known),
      description: r.remark?.replace(/\s+/g, " ").trim() || (r.amountIn > 0 ? "Loan" : "Loan repaid"),
      lent: r.amountIn,
      repaid: r.amountOut,
      cashEntryNo: r.entryNo,
      book: r.book,
    }))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** What is still owed to each lender, largest first. */
export function owedByLender(rows: LoanRow[]): { lender: string; owed: number }[] {
  const owed = new Map<string, number>();
  for (const r of rows) owed.set(r.lender, (owed.get(r.lender) ?? 0) + r.lent - r.repaid);
  return [...owed].map(([lender, n]) => ({ lender, owed: n })).sort((a, b) => b.owed - a.owed || a.lender.localeCompare(b.lender));
}

/** The loan rounds share one column, as do the Phase 3 instalments; every other venture has its own. */
export function ventureGroup(venture: string | null): string {
  const v = venture?.trim() ?? "";
  if (/^loan/i.test(v)) return "Loans";
  if (/^phase\s*3/i.test(v)) return "Phase 3";
  return v || "Other";
}

const GROUP_ORDER = ["Dairy", "Phase 3", "Fattening", "Loans"];

type Sums = { byGroup: Record<string, number>; putIn: number; takenBack: number; net: number };
export type PartnerSummarySheet = {
  groups: string[];
  partners: (Sums & { partner: string; share: number })[];
  totals: Sums;
};

const noSums = (): Sums => ({ byGroup: {}, putIn: 0, takenBack: 0, net: 0 });

/** The summary sheet: one line per partner, largest capital first. */
export function summariseByPartner(rows: CapitalRow[]): PartnerSummarySheet {
  const byPartner = new Map<string, Sums>();
  const totals = noSums();
  const groups = new Set<string>();
  for (const r of rows) {
    const group = ventureGroup(r.venture);
    groups.add(group);
    const sums = byPartner.get(r.partner) ?? noSums();
    byPartner.set(r.partner, sums);
    for (const s of [sums, totals]) {
      s.byGroup[group] = (s.byGroup[group] ?? 0) + r.credit - r.debit;
      s.putIn += r.credit;
      s.takenBack += r.debit;
      s.net += r.credit - r.debit;
    }
  }
  const rank = (g: string) => (GROUP_ORDER.indexOf(g) + 1) || GROUP_ORDER.length + 1;
  return {
    groups: [...groups].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)),
    partners: [...byPartner]
      .map(([partner, s]) => ({ partner, ...s, share: totals.net ? s.net / totals.net : 0 }))
      .sort((a, b) => b.net - a.net || a.partner.localeCompare(b.partner)),
    totals,
  };
}
