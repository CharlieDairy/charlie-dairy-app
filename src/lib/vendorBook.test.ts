import { test } from "node:test";
import assert from "node:assert/strict";
import { vendorBook } from "./vendorBook";

const on = (d: string) => new Date(`${d}T00:00:00.000Z`);
const pay = (entryNo: number, date: string, party: string, amountOut: number, billId: string | null = null) => ({
  id: `p${entryNo}`, entryNo, date: on(date), party, category: "Opex Feed", mode: "CASH", remark: "payment", amountOut, billId,
});

test("a bill raises what is owed, its payment lowers it, a payment on the spot leaves it alone", () => {
  const lines = vendorBook(
    ["Adam Wanda", "Silage supplier"],
    [{ id: "b1", date: on("2026-12-01"), supplier: "adam wanda", category: "Opex Feed", description: null, amount: 100 }],
    [pay(3, "2026-12-03", "Adam Wanda", 60, "b1"), pay(2, "2026-12-02", "Silage supplier", 500), pay(4, "2026-12-04", "Somebody else", 9)],
  );
  assert.deepEqual(lines.map((l) => [l.date, l.supplier, l.bill, l.paid, l.owed, l.totalPaid]), [
    ["2026-12-01", "Adam Wanda", 100, 0, 100, 0],
    ["2026-12-02", "Silage supplier", 500, 500, 100, 500],
    ["2026-12-03", "Adam Wanda", 0, 60, 40, 560],
  ]);
});
