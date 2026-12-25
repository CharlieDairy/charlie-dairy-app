import test from "node:test";
import assert from "node:assert/strict";
import { ageBalances } from "./arAging";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const asOf = d("2026-12-25");
const sales = [
  { buyer: "A", date: d("2026-09-30"), amount: 1000 },
  { buyer: "A", date: d("2026-12-20"), amount: 500 },
];

test("payments clear the amount owed before September first, then the oldest sales", () => {
  const [row] = ageBalances(sales, new Map([["A", 2200]]), new Map([["A", 2000]]), asOf);
  assert.deepEqual(row, { buyer: "A", current: 500, days31to60: 0, days61to90: 800, over90: 0, total: 1300 });
});

test("an unpaid opening amount is over 90 days old, even with no sales", () => {
  const rows = ageBalances([], new Map(), new Map([["B", 700]]), asOf);
  assert.deepEqual(rows.map((r) => [r.buyer, r.over90, r.total]), [["B", 700, 700]]);
});

test("a negative opening amount counts as paid in advance", () => {
  const [row] = ageBalances(sales, new Map(), new Map([["A", -1200]]), asOf);
  assert.equal(row.total, 300);
});

test("a customer who has paid everything is not listed", () => {
  assert.deepEqual(ageBalances(sales, new Map([["A", 1500]]), new Map(), asOf), []);
});
