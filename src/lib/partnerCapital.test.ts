import { test } from "node:test";
import assert from "node:assert/strict";
import { capitalFromCash, loansFrom, owedByLender, partnerName, summariseByPartner, ventureGroup, PARTNER_NOT_NAMED } from "./partnerCapital";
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

test("loan rounds and Phase 3 instalments share a column", () => {
  assert.equal(ventureGroup("LOAN 23- 2"), "Loans");
  assert.equal(ventureGroup("Phase 3.1"), "Phase 3");
  assert.equal(ventureGroup("Dairy"), "Dairy");
  assert.equal(ventureGroup(null), "Other");
});

test("the summary has one line per partner with net capital and share", () => {
  const line = (partner: string, venture: string, credit: number, debit = 0) => ({
    id: partner + venture + credit + debit, date: new Date(), partner, description: "", venture, credit, debit, cashEntryNo: null,
  });
  const sheet = summariseByPartner([line("Maaz", "Dairy", 100), line("Abid", "Dairy", 300), line("Abid", "LOAN 22", 200), line("Abid", "LOAN 22", 0, 200)]);
  assert.deepEqual(sheet.groups, ["Dairy", "Loans"]);
  assert.deepEqual(sheet.partners.map((p) => [p.partner, p.net, p.share]), [["Abid", 300, 0.75], ["Maaz", 100, 0.25]]);
  assert.equal(sheet.partners[0].takenBack, 200);
  assert.equal(sheet.totals.net, 400);
});
