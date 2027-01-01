// Partner money is typed in one place, the Cash Book. The Partner Capital ledger is that money plus the older history
// that was loaded into the ledger, which runs up to 30 September 2026.
import { classifyCash, isPartnerMoney, type ClassifiableRow } from "@/lib/accounting/cashClass";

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

/** The ledger rows that come from the cash books: partner money dated from the start date above. */
export function capitalFromCash(rows: CashCapitalSource[], known: string[]): CapitalRow[] {
  return rows
    .filter((r) => r.date >= CASH_BOOK_CAPITAL_FROM && isPartnerMoney(classifyCash(r)))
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
