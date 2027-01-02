import { test } from "node:test";
import assert from "node:assert/strict";
import { costsByYear, landCosts, rentBillId, rentMonths, rentMonthsDue, rentSchedule } from "./agriLand";

const on = (d: string) => new Date(`${d}T00:00:00.000Z`);

test("the rent agreement runs January 2027 to April 2028", () => {
  const months = rentMonths();
  assert.equal(months.length, 16);
  assert.equal(months[0], "2027-01");
  assert.equal(months[11], "2027-12");
  assert.equal(months[15], "2028-04");
});

test("a month falls due on its 1st", () => {
  assert.deepEqual(rentMonthsDue("2026-12-31"), []);
  assert.deepEqual(rentMonthsDue("2027-01-01"), ["2027-01"]);
  assert.deepEqual(rentMonthsDue("2027-02-28"), ["2027-01", "2027-02"]);
  assert.equal(rentMonthsDue("2030-01-01").length, 16);
});

test("the schedule shows paid, part paid, due and not yet due", () => {
  const bill = (month: string, ...paid: number[]) => ({ id: rentBillId(month), amount: 56_000, payments: paid.map((amountOut) => ({ amountOut })) });
  const rows = rentSchedule([bill("2027-01", 56_000), bill("2027-02", 20_000), bill("2027-03")], "2027-03-02");
  assert.deepEqual(rows.slice(0, 4).map((r) => [r.status, r.left]), [["Paid", 0], ["Part paid", 36_000], ["Due", 56_000], ["Not yet due", 56_000]]);
});

test("land costs: the book's spending and direct Agri payments, never the money moved between them", () => {
  const costs = landCosts(
    [
      { date: on("2024-04-17"), remark: "Fertilizer", category: "AGRI", amountIn: 0, amountOut: 42_400 },
      { date: on("2024-04-16"), remark: "Cash from Hafiz sb", category: null, amountIn: 100_000, amountOut: 0 },
      { date: on("2024-05-23"), remark: "Water to losan Fodder (wrong entery on 22-Apr-24", category: null, amountIn: 3_500, amountOut: 0 },
      { date: on("2024-05-23"), remark: "Wrong entery Cash by Abid sb for L1 to L5", category: null, amountIn: 0, amountOut: 2_000 },
    ],
    [
      { date: on("2025-04-22"), remark: "Payment To Landlord for land lease", category: "Agri Land lease", mode: "CASH", amountOut: 150_000 },
      { date: on("2025-05-10"), remark: "Use for Agri Expence", category: "Opex", mode: "CASH", amountOut: 45_000 },
    ]
  );
  assert.equal(costs.reduce((n, c) => n + c.amount, 0), 42_400 - 3_500 + 150_000);
  assert.deepEqual(costsByYear(costs), [
    { year: "2024", rent: 0, other: 38_900, total: 38_900 },
    { year: "2025", rent: 150_000, other: 0, total: 150_000 },
  ]);
});
