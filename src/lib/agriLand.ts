// The agriculture land: its rent agreement, and what counts as a cost of the land.
import { billRemaining } from "./money";

/** Owner's instruction (2 Jan 2027): Rs 56,000 a month on the 1st, January 2027 to April 2028. */
export const AGRI_RENT = {
  amount: 56_000,
  first: "2027-01",
  last: "2028-04",
  supplier: "Agri land landlord",
  /** the cash book category: counted as a running cost when paid */
  category: "Agri Land lease",
} as const;

/** Every month of the agreement, as YYYY-MM. */
export function rentMonths(): string[] {
  const months: string[] = [];
  let [year, month] = AGRI_RENT.first.split("-").map(Number);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    months.push(key);
    if (key >= AGRI_RENT.last) return months;
    month = (month % 12) + 1;
    if (month === 1) year += 1;
  }
}

/** The months whose rent has fallen due by `today` (YYYY-MM-DD). */
export const rentMonthsDue = (today: string) => rentMonths().filter((m) => `${m}-01` <= today);

/** One bill per month under a fixed id, so that a month can never be raised twice. */
export const rentBillId = (month: string) => `agri-rent-${month}`;

export type RentRow = { month: string; rent: number; paid: number; left: number; status: "Paid" | "Part paid" | "Due" | "Not yet due"; billId: string | null };

/** The agreement month by month, against the bills raised for it and what has been paid on them. */
export function rentSchedule(bills: { id: string; amount: number; payments: { amountOut: number }[] }[], today: string): RentRow[] {
  const byId = new Map(bills.map((b) => [b.id, b]));
  return rentMonths().map((month) => {
    const bill = byId.get(rentBillId(month));
    const rent = bill?.amount ?? AGRI_RENT.amount;
    const left = bill ? billRemaining(bill.amount, bill.payments) : rent;
    const paid = Math.round((rent - left) * 100) / 100;
    const status = left === 0 ? "Paid" : paid > 0 ? "Part paid" : `${month}-01` <= today ? "Due" : "Not yet due";
    return { month, rent, paid, left, status, billId: bill?.id ?? null };
  });
}

export type LandCost = { date: string; details: string; paidFrom: string; amount: number; rent: boolean };

const isRent = (text: string) => /land lease|lease payment|land ?lord|land rent/i.test(text);
const WRONG = /wrong ent/i;

/**
 * The land's costs: what the Agri Costing book paid out, and what the Cash Book paid directly under an "Agri..."
 * category. Money moved into the Agri Costing book is not a cost by itself (its spending is), so it is not counted.
 */
export function landCosts(
  book: { date: Date; remark: string; category: string | null; amountIn: number; amountOut: number }[],
  cash: { date: Date; remark: string | null; category: string; mode: string; amountOut: number }[]
): LandCost[] {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const fromBook: LandCost[] = [];
  for (const e of book) {
    const wrong = WRONG.test(e.remark);
    // a receipt typed by mistake is taken back out ("Wrong entry Cash by ...") and is no cost;
    // a cost typed by mistake comes back as money in, and is taken off
    if (e.amountOut > 0 && !(wrong && /cash by/i.test(e.remark))) {
      fromBook.push({ date: day(e.date), details: e.remark, paidFrom: "Agri Costing book", amount: e.amountOut, rent: isRent(e.remark) });
    } else if (e.amountIn > 0 && wrong && !/cash by/i.test(e.remark)) {
      fromBook.push({ date: day(e.date), details: e.remark, paidFrom: "Agri Costing book", amount: -e.amountIn, rent: false });
    }
  }
  const direct: LandCost[] = cash
    .filter((t) => t.amountOut > 0 && /^agri/i.test(t.category.trim()))
    .map((t) => ({
      date: day(t.date),
      details: t.remark ?? t.category,
      paidFrom: t.mode === "BANK" ? "Bank" : "Cash Book",
      amount: t.amountOut,
      rent: isRent(`${t.category} ${t.remark ?? ""}`),
    }));
  return [...fromBook, ...direct].sort((a, b) => a.date.localeCompare(b.date));
}

/** Rent and other land costs, year by year. */
export function costsByYear(costs: LandCost[]) {
  const years = new Map<string, { rent: number; other: number }>();
  for (const c of costs) {
    const year = c.date.slice(0, 4);
    const y = years.get(year) ?? { rent: 0, other: 0 };
    y[c.rent ? "rent" : "other"] += c.amount;
    years.set(year, y);
  }
  return [...years.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([year, y]) => ({ year, ...y, total: y.rent + y.other }));
}
