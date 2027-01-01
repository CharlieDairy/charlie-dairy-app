import test from "node:test";
import assert from "node:assert/strict";
import { customerAccount } from "./customerAccount";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const sales = [
  { date: d("2026-09-02"), litres: 2, amount: 300 },
  { date: d("2026-10-01"), litres: 1, amount: 150 },
];
const payments = [
  { date: d("2026-10-01"), amount: 500 },
  { date: d("2026-09-02"), amount: 100 },
];

test("Milk adds to the balance, money takes it off, milk first on the same day", () => {
  const a = customerAccount(1000, sales, payments);
  assert.deepEqual(a.lines.map((l) => [l.sale ? "sale" : "paid", l.balance]), [["sale", 1300], ["paid", 1200], ["sale", 1350], ["paid", 850]]);
  assert.deepEqual([a.broughtForward, a.litres, a.due, a.collected, a.closing], [1000, 3, 450, 600, 850]);
});

test("A later period brings the earlier balance forward", () => {
  const a = customerAccount(1000, sales, payments, { start: d("2026-10-01"), end: d("2026-11-01") });
  assert.deepEqual([a.broughtForward, a.due, a.collected, a.closing, a.lines.length], [1200, 150, 500, 850, 2]);
});

test("The 31 August amount is left out of a period that ends before it", () => {
  const a = customerAccount(1000, sales, payments, { start: d("2026-07-01"), end: d("2026-08-01") });
  assert.deepEqual([a.broughtForward, a.closing, a.lines.length], [0, 0, 0]);
});
