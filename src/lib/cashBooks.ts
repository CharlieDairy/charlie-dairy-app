// The Cash Books: copies of the owner's CashBook books, each with its own entries and running balance.
// They are records only; nothing here is counted in the accounts.
import { parseCsv } from "./bulk/csv";

export type CashBookRow = {
  /** the clock time written in the book, held as UTC so it never shifts */
  date: Date;
  remark: string;
  party: string | null;
  category: string | null;
  mode: string | null;
  project: string | null;
  enteredBy: string | null;
  amountIn: number;
  amountOut: number;
  /** the balance CashBook itself showed after this row */
  balance: number;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "31 Dec 2026" + "07:43 PM" */
export function bookDate(day: string, time: string): Date {
  const d = /^(\d{1,2}) (\w{3})\w* (\d{4})$/.exec(day.trim());
  const t = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(time.trim());
  const month = d ? MONTHS.indexOf(d[2]) : -1;
  if (!d || month < 0) throw new Error(`Not a CashBook date: "${day}"`);
  const hour = t ? (Number(t[1]) % 12) + (t[3] === "PM" ? 12 : 0) : 0;
  return new Date(Date.UTC(Number(d[3]), month, Number(d[1]), hour, t ? Number(t[2]) : 0));
}

const amount = (s: string | undefined) => {
  const n = Number((s ?? "").replace(/,/g, "").trim() || 0);
  if (!Number.isFinite(n)) throw new Error(`Not an amount: "${s}"`);
  return n;
};

/** One CashBook report (CSV). Columns differ a little from book to book, so they are found by name. */
export function parseCashBookCsv(text: string): CashBookRow[] {
  const [head, ...rows] = parseCsv(text.replace(/^\uFEFF/, ""));
  const col = (name: string) => head.indexOf(name);
  for (const needed of ["Date", "Time", "Remark", "Cash In", "Cash Out", "Balance"]) {
    if (col(needed) < 0) throw new Error(`The report has no "${needed}" column`);
  }
  // a totals line at the foot of a report has no date
  return rows.filter((r) => (r[col("Date")] ?? "").trim() && (r[col("Time")] ?? "").trim()).map((r) => {
    const get = (name: string) => (col(name) < 0 ? "" : (r[col(name)] ?? "").trim());
    return {
      date: bookDate(get("Date"), get("Time")),
      remark: get("Remark"),
      party: get("Party") || null,
      category: get("Category") || null,
      mode: get("Mode") || null,
      project: get("Project/Land Name") || null,
      enteredBy: get("Entry By") || null,
      amountIn: amount(get("Cash In")),
      amountOut: amount(get("Cash Out")),
      balance: amount(get("Balance")),
    };
  });
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** Oldest first, each with the balance after it. Entries of the same minute keep the order they were written in. */
export function withBalances<T extends { date: Date; seq: number; amountIn: number; amountOut: number }>(entries: T[]): (T & { balance: number })[] {
  let balance = 0;
  return [...entries]
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.seq - b.seq)
    .map((e) => {
      balance = cents(balance + e.amountIn - e.amountOut);
      return { ...e, balance };
    });
}

/**
 * Entries of the same minute are not always listed in the order CashBook added them up. Put them in the order that
 * gives each row the balance CashBook showed. Rows that can't be placed that way stay as they were.
 */
export function inBalanceOrder<T extends { date: Date; amountIn: number; amountOut: number; balance: number }>(rows: T[]): T[] {
  const out: T[] = [];
  let balance = 0;
  for (let i = 0; i < rows.length; ) {
    let j = i;
    while (j < rows.length && rows[j].date.getTime() === rows[i].date.getTime()) j++;
    const left = rows.slice(i, j);
    while (left.length) {
      const k = left.findIndex((r) => Math.abs(cents(balance + r.amountIn - r.amountOut) - r.balance) < 0.01);
      const [next] = left.splice(Math.max(0, k), 1);
      balance = cents(balance + next.amountIn - next.amountOut);
      out.push(next);
    }
    i = j;
  }
  return out;
}

/** These two copies are the same books as Petty cash and Bank in the Cash Book, so they are not listed a second time. */
export const IN_THE_CASH_REGISTER = ["Charlie - daily petty cash", "Meezan Bank Account"];
