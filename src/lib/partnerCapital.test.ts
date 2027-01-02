import { test } from "node:test";
import assert from "node:assert/strict";
import { capitalFromCash, loansFrom, owedByLender, partnerName, isVentureTransfer, revalue, summariseByPartner, PARTNER_NOT_NAMED } from "./partnerCapital";
import { classifyCash, isPartnerMoney } from "./accounting/cashClass";
import { LOAN_IN_CATEGORY, LOAN_OUT_CATEGORY } from "./money";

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

test("a loan from a partner is private partner money but not capital", () => {
  const lent = row("2026-11-02", { category: LOAN_IN_CATEGORY, party: null, remark: "Cash Received Loan from Junaid sb" });
  assert.equal(classifyCash(lent), "LOAN_IN");
  assert.equal(isPartnerMoney(classifyCash(lent)), true);
  assert.equal(capitalFromCash([lent], KNOWN).length, 0);
});

test("what is owed to a lender is what was lent less what was paid back", () => {
  const loan = (date: string, category: string, amountIn: number, amountOut: number) => ({ ...row(date, { category, party: "Abid", amountIn, amountOut }), book: null });
  const loans = loansFrom([loan("2026-12-01", LOAN_OUT_CATEGORY, 0, 400), loan("2026-11-01", LOAN_IN_CATEGORY, 1000, 0)], KNOWN);
  assert.deepEqual(loans.map((l) => [l.lent, l.repaid]), [[1000, 0], [0, 400]]);
  assert.deepEqual(owedByLender(loans), [{ lender: "Abid", owed: 600 }]);
});

const entry = (partner: string, venture: string, credit: number, debit = 0, description = "", date = "2022-01-01") => ({
  id: partner + venture + credit + debit + date, date: new Date(`${date}T00:00:00Z`), partner, description, venture, credit, debit, cashEntryNo: null,
});

test("a partner outside the Dairy gets none of the new value; that share is divided equally among the others", () => {
  const { lines, totals } = revalue(
    [entry("Abid", "Fattening", 100), entry("Abid", "Dairy", 500), entry("Maaz", "Fattening", 100), entry("Maaz", "Dairy", 100), entry("Hafiz", "Fattening", 200), entry("Maaz", "Dairy", 999, 0, "", "2027-01-01")],
    new Date("2026-10-08T00:00:00Z"),
    1000,
  );
  assert.deepEqual(lines.map((l) => [l.partner, l.fattening, l.capital, Math.round(l.newValue)]), [["Abid", 100, 600, 700], ["Hafiz", 200, 200, 0], ["Maaz", 100, 200, 300]]);
  assert.equal(totals.capital, 1000);
  assert.equal(Math.round(totals.newValue), 1000);
  assert.equal(lines[1].fatteningShare, 0.5);
});

test("balance to go is the named partner's capital less each Dairy partner's", () => {
  const { lines } = revalue(
    [entry("Abid", "Dairy", 600), entry("Farhan", "Dairy", 400), entry("Maaz", "Dairy", 650), entry("Hafiz", "Fattening", 200), entry("Farhan", "Dairy", 50, 0, "", "2027-01-01")],
    new Date("2026-10-08T00:00:00Z"),
    1000,
    "Abid",
  );
  assert.deepEqual(lines.map((l) => [l.partner, l.balanceToGo]), [["Abid", 0], ["Farhan", 150], ["Hafiz", null], ["Maaz", -50]]);
  assert.equal(lines[1].capital, 400);
});

test("moving capital between ventures changes the columns but not the totals", () => {
  const sheet = summariseByPartner([
    entry("Junaid", "Dairy", 500),
    entry("Junaid", "Fattening", 200, 0, "non transaction - adjustment entry for summary pivot"),
    entry("Junaid", "Dairy", 0, 200, "non transaction - adjustment entry for summary pivot"),
  ]);
  assert.deepEqual(sheet.totals.byGroup, { Dairy: 300, Fattening: 200 });
  assert.equal(sheet.totals.net, 500);
  assert.equal(isVentureTransfer("non transaction - adjustment entry for summary pivot"), true);
  assert.equal(isVentureTransfer("Capital - Phase 1"), false);
});

test("the summary has one line per partner by name and one column per venture in the order they began", () => {
  const sheet = summariseByPartner([
    entry("Maaz", "LOAN_P", 100, 0, "", "2025-04-22"),
    entry("Abid", "Dairy", 300, 0, "", "2022-02-08"),
    entry("Abid", "LOAN 22", 200, 0, "", "2022-09-01"),
    entry("Abid", "Fattening", 400, 0, "", "2021-02-09"),
  ]);
  assert.deepEqual(sheet.groups, ["Fattening", "Dairy", "LOAN 22", "LOAN_P"]);
  assert.deepEqual(sheet.partners.map((p) => [p.partner, p.net, p.share]), [["Abid", 900, 0.9], ["Maaz", 100, 0.1]]);
  assert.equal(sheet.totals.net, 1000);
});
