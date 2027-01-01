import { test } from "node:test";
import assert from "node:assert/strict";
import { capitalFromCash, partnerName, PARTNER_NOT_NAMED } from "./partnerCapital";

const KNOWN = ["Abid", "Junaid", "Maaz"];
const row = (date: string, over: Partial<Parameters<typeof capitalFromCash>[0][number]> = {}) => ({
  id: date, entryNo: 1, date: new Date(`${date}T00:00:00Z`), category: "Cash from Company", party: "Abid", remark: null,
  amountIn: 1000, amountOut: 0, ...over,
});

test("the typed name takes the ledger's spelling", () => {
  assert.equal(partnerName("abid sb", null, KNOWN), "Abid");
  assert.equal(partnerName("Hamza", null, KNOWN), "Hamza");
});

test("with no name typed, the remark is used only when it names one partner", () => {
  assert.equal(partnerName(null, "Loan from Junaid sb\nfor silage", KNOWN), "Junaid");
  assert.equal(partnerName(null, "Abid and Maaz deposit", KNOWN), PARTNER_NOT_NAMED);
  assert.equal(partnerName(null, null, KNOWN), PARTNER_NOT_NAMED);
});

test("money in is capital added, money out is capital taken back", () => {
  const [inRow] = capitalFromCash([row("2026-10-01")], KNOWN);
  assert.equal(inRow.credit, 1000);
  assert.equal(inRow.venture, "Dairy");
  const [outRow] = capitalFromCash([row("2026-11-05", { amountIn: 0, amountOut: 400 })], KNOWN);
  assert.equal(outRow.debit, 400);
});

test("history before the start date and ordinary entries are left out", () => {
  assert.equal(capitalFromCash([row("2026-09-30")], KNOWN).length, 0);
  assert.equal(capitalFromCash([row("2026-10-02", { category: "Opex", party: null, amountIn: 0, amountOut: 5 })], KNOWN).length, 0);
});
