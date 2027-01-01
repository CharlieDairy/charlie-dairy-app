// One customer's running account: each day's milk adds to what they owe, each payment takes it off.
// Pass only billed sales (history loaded from the cash ledger was already paid and is not part of the account).
import { OPENING_DATE } from "./arAging";

type Sale = { date: Date; litres: number; amount: number };
type Payment = { date: Date; amount: number };

export type AccountLine<S, P> =
  | { date: Date; balance: number; sale: S; payment?: undefined }
  | { date: Date; balance: number; payment: P; sale?: undefined };

const cents = (n: number) => Math.round(n * 100) / 100;

export function customerAccount<S extends Sale, P extends Payment>(
  openingBalance: number,
  sales: S[],
  payments: P[],
  range?: { start: Date; end: Date }, // end not included
) {
  const before = (d: Date) => !!range && d < range.start;
  const inside = (d: Date) => !range || (d >= range.start && d < range.end);
  const total = (rows: { amount: number }[]) => rows.reduce((n, r) => n + r.amount, 0);

  // what they owed on 31 August, unless the period is over before then
  const opening = !range || range.end > OPENING_DATE ? openingBalance : 0;
  const broughtForward = cents(opening + total(sales.filter((s) => before(s.date))) - total(payments.filter((p) => before(p.date))));

  // on one day the milk comes first, then the money
  const entries = [
    ...sales.filter((s) => inside(s.date)).map((sale) => ({ date: sale.date, sale, payment: undefined, change: sale.amount })),
    ...payments.filter((p) => inside(p.date)).map((payment) => ({ date: payment.date, sale: undefined, payment, change: -payment.amount })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || Number(!!a.payment) - Number(!!b.payment));

  let balance = broughtForward;
  const lines = entries.map(({ change, ...entry }) => {
    balance = cents(balance + change);
    return { ...entry, balance } as AccountLine<S, P>;
  });

  return {
    broughtForward,
    lines,
    litres: cents(lines.reduce((n, l) => n + (l.sale?.litres ?? 0), 0)),
    due: cents(lines.reduce((n, l) => n + (l.sale?.amount ?? 0), 0)),
    collected: cents(lines.reduce((n, l) => n + (l.payment?.amount ?? 0), 0)),
    closing: balance,
  };
}
