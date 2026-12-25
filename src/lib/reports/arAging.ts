// What each customer still owes, by age. Payments are lump sums against a customer, not against one bill, so they are
// used up oldest first: the amount owed before the app started billing, then each sale in date order.

/** Opening amounts are what was owed at the end of this day (billing in the app starts on 1 September 2026). */
export const OPENING_DATE = new Date("2026-08-31T00:00:00.000Z");

export type ArAgingRow = {
  buyer: string;
  current: number;
  days31to60: number;
  days61to90: number;
  over90: number;
  total: number;
};

export function ageBalances(
  sales: { buyer: string; date: Date; amount: number }[], // oldest first
  paid: Map<string, number>,
  openings: Map<string, number>,
  asOf: Date,
): ArAgingRow[] {
  const owed = new Map<string, { date: Date; remaining: number }[]>();
  const spare = new Map(paid);
  for (const [buyer, amount] of openings) {
    if (amount > 0) owed.set(buyer, [{ date: OPENING_DATE, remaining: amount }]);
    // a negative opening amount is money paid in advance
    else spare.set(buyer, (spare.get(buyer) ?? 0) - amount);
  }
  for (const s of sales) {
    if (!owed.has(s.buyer)) owed.set(s.buyer, []);
    owed.get(s.buyer)!.push({ date: s.date, remaining: s.amount });
  }

  const rows: ArAgingRow[] = [];
  for (const [buyer, items] of owed) {
    let pool = spare.get(buyer) ?? 0;
    const row = { buyer, current: 0, days31to60: 0, days61to90: 0, over90: 0, total: 0 };
    for (const item of items) {
      const used = Math.max(0, Math.min(pool, item.remaining));
      pool -= used;
      const left = item.remaining - used;
      if (left <= 0.01) continue;
      const age = Math.floor((asOf.getTime() - item.date.getTime()) / 86_400_000);
      if (age <= 30) row.current += left;
      else if (age <= 60) row.days31to60 += left;
      else if (age <= 90) row.days61to90 += left;
      else row.over90 += left;
      row.total += left;
    }
    if (row.total > 0.01) rows.push(row);
  }
  return rows.sort((a, b) => b.total - a.total);
}
