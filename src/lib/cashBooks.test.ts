import test from "node:test";
import assert from "node:assert/strict";
import { bookDate, inBalanceOrder, parseCashBookCsv, withBalances } from "./cashBooks";

test("CashBook date and time are read as written", () => {
  assert.equal(bookDate("31 Dec 2026", "07:43 PM").toISOString(), "2026-12-31T19:43:00.000Z");
  assert.equal(bookDate("01 Jan 2027", "12:05 AM").toISOString(), "2027-01-01T00:05:00.000Z");
  assert.equal(bookDate("01 Jan 2027", "12:05 PM").toISOString(), "2027-01-01T12:05:00.000Z");
  assert.throws(() => bookDate("2027-01-01", "12:05 PM"));
});

test("A report is read by column name, with remarks over several lines", () => {
  const csv = '"Date","Time","Remark","Category","Mode","Entry By","Cash In","Cash Out","Balance"\r\n"02 Jan 2027","09:00 AM","Milk\nbill","","Cash","A","","1,500","-1500"\r\n';
  const [row] = parseCashBookCsv(csv);
  assert.deepEqual(
    [row.remark, row.party, row.category, row.project, row.amountIn, row.amountOut, row.balance],
    ["Milk\nbill", null, null, null, 0, 1500, -1500],
  );
});

test("The running balance follows date, then the order written", () => {
  const d = (s: string) => new Date(`${s}T10:00:00.000Z`);
  const rows = withBalances([
    { date: d("2027-01-02"), seq: 3, amountIn: 0, amountOut: 40 },
    { date: d("2027-01-01"), seq: 2, amountIn: 0.2, amountOut: 0 },
    { date: d("2027-01-01"), seq: 1, amountIn: 0.1, amountOut: 0 },
  ]);
  assert.deepEqual(rows.map((r) => [r.seq, r.balance]), [[1, 0.1], [2, 0.3], [3, -39.7]]);
});

test("Entries of the same minute are put in the order CashBook added them", () => {
  const date = new Date("2027-01-01T10:00:00.000Z");
  const rows = [
    { date, amountIn: 0, amountOut: 30, balance: 70 },
    { date, amountIn: 100, amountOut: 0, balance: 100 },
  ];
  assert.deepEqual(inBalanceOrder(rows).map((r) => r.balance), [100, 70]);
});
