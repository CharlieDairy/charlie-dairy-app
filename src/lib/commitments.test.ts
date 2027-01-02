import { test } from "node:test";
import assert from "node:assert/strict";
import { byMonth, commitments, monthSummary } from "./commitments";
import { rentSchedule } from "./agriLand";
import { salaryPaidByMonth } from "./salaries";

const on = (d: string) => new Date(`${d}T00:00:00.000Z`);

test("more than a month's salary in one payment goes to the earliest month still short", () => {
  // "salary Nov 60k and 15k from pending salary of Oct, now 45k still pending"
  const paid = salaryPaidByMonth(60_000, [{ amount: 60_000, forMonth: "2026-09", date: on("2026-10-21") }, { amount: 75_000, forMonth: "2026-11", date: on("2026-12-19") }], "2026-12");
  assert.deepEqual([...paid], [["2026-10", 15_000], ["2026-11", 60_000], ["2026-12", 0]]);
});

test("part payments add up within their month", () => {
  const pay = (amount: number, date: string) => ({ amount, forMonth: "2026-12", date: on(date) });
  assert.equal(salaryPaidByMonth(32_000, [pay(10_000, "2026-12-09"), pay(10_000, "2026-12-19"), pay(12_000, "2026-12-30")], "2026-12").get("2026-12"), 32_000);
});

test("lines and months: salaries, rent and bills, with a Cash Book link only for what can be paid now", () => {
  const lines = commitments({
    staff: [{ id: "e1", name: "Basit", monthlySalary: 60_000, payments: [] }, { id: "e2", name: "No salary set", monthlySalary: null, payments: [] }],
    rent: rentSchedule([{ id: "agri-rent-2027-01", amount: 56_000, payments: [] }], "2027-01-02"),
    bills: [{ id: "b1", date: on("2027-01-01"), supplier: "Vet", amount: 5_000, payments: [{ amountOut: 5_000 }] }],
    today: "2027-01-02",
  });
  assert.equal(lines.filter((l) => l.kind === "Salary").length, 19); // October 2026 to April 2028
  const january = lines.filter((l) => l.month === "2027-01");
  assert.deepEqual(january.map((l) => [l.kind, l.left, l.pay !== null]), [["Salary", 60_000, true], ["Land rent", 56_000, true], ["Bill", 0, false]]);
  assert.equal(lines.find((l) => l.month === "2027-02" && l.kind === "Salary")!.pay, null);
  const months = byMonth(lines, "2027-01");
  assert.equal(months[0].month, "2026-10");
  assert.deepEqual(months.find((m) => m.month === "2027-01"), { month: "2027-01", salary: 60_000, rent: 56_000, bills: 5_000, committed: 121_000, paid: 5_000, left: 116_000 });
  const january2027 = monthSummary(lines, "2027-01");
  assert.deepEqual(january2027.total, { committed: 121_000, paid: 5_000, left: 116_000 });
  assert.deepEqual(january2027.rent, { committed: 56_000, paid: 0, left: 56_000 });
  assert.equal(january2027.earlier, 180_000); // October to December salaries
  assert.equal(monthSummary(lines, "all").earlier, 0);
  assert.equal(monthSummary(lines, "all").total.left, lines.reduce((n, l) => n + l.left, 0));
});
