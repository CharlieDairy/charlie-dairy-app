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

/** An entry that only moves a partner's capital from one venture to another: no money went in or out. */
export const isVentureTransfer = (description: string): boolean => /^venture transfer/i.test(description.trim());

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
      if (!isVentureTransfer(r.description)) {
        s.putIn += r.credit;
        s.takenBack += r.debit;
      }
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

/** The owner's revaluation: capital paid in up to this day, against what the assets were then valued at. */
export const VALUATION = { asAt: new Date("2026-10-08T00:00:00.000Z"), newAssetValue: 14_964_000, balanceAgainst: "Abid" };

export type ValuationLine = {
  partner: string; fattening: number; fatteningShare: number; capital: number; oldShare: number; newShare: number; newValue: number;
  /**
   * What this partner still has to put in to equal the partner measured against (below zero: already ahead), counting all
   * capital to date, so it comes down as it is paid. Null for that partner and for one outside the Dairy.
   */
  balanceToGo: number | null;
};

/**
 * How the new asset value is shared. The partnership started on the Fattening money; the assets valued now belong to the
 * partners who went on into the Dairy. A partner who did not has no part of them, and that partner's share of the old
 * capital is divided equally among those who did.
 */
export function revalue(rows: CapitalRow[], asAt: Date, newAssetValue: number, balanceAgainst?: string): { lines: ValuationLine[]; totals: Omit<ValuationLine, "partner" | "balanceToGo"> } {
  const byPartner = new Map<string, { fattening: number; dairy: number; capital: number }>();
  for (const r of rows) {
    if (r.date > asAt) continue;
    const s = byPartner.get(r.partner) ?? { fattening: 0, dairy: 0, capital: 0 };
    byPartner.set(r.partner, s);
    const net = r.credit - r.debit;
    const group = ventureGroup(r.venture);
    if (group === "Fattening") s.fattening += net;
    if (group === "Dairy") s.dairy += net;
    s.capital += net;
  }
  const all = [...byPartner];
  const capital = all.reduce((n, [, s]) => n + s.capital, 0);
  const fattening = all.reduce((n, [, s]) => n + s.fattening, 0);
  const inDairy = all.filter(([, s]) => s.dairy > 0.5);
  const outside = capital - inDairy.reduce((n, [, s]) => n + s.capital, 0);
  const extra = capital && inDairy.length ? outside / capital / inDairy.length : 0;

  const toDate = new Map<string, number>();
  for (const r of rows) toDate.set(r.partner, (toDate.get(r.partner) ?? 0) + r.credit - r.debit);
  const target = balanceAgainst ? toDate.get(balanceAgainst) : undefined;

  const lines = all
    .map(([partner, s]) => {
      const oldShare = capital ? s.capital / capital : 0;
      const newShare = s.dairy > 0.5 ? oldShare + extra : 0;
      const balanceToGo = target !== undefined && partner !== balanceAgainst && s.dairy > 0.5 ? target - toDate.get(partner)! : null;
      return { partner, fattening: s.fattening, fatteningShare: fattening ? s.fattening / fattening : 0, capital: s.capital, oldShare, newShare, newValue: newShare * newAssetValue, balanceToGo };
    })
    .sort((a, b) => a.partner.localeCompare(b.partner));
  const sum = (key: Exclude<keyof ValuationLine, "partner" | "balanceToGo">) => lines.reduce((n, l) => n + l[key], 0);
  return {
    lines,
    totals: { fattening, fatteningShare: sum("fatteningShare"), capital, oldShare: sum("oldShare"), newShare: sum("newShare"), newValue: sum("newValue") },
  };
}
