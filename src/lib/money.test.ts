import test from "node:test";
import assert from "node:assert/strict";
import { classifyCash } from "@/lib/accounting/cashClass";
import { extractSoldTags, extractTags } from "@/lib/reports/tagMatch";
import {
  ANIMAL_SALE_CATEGORY, EXPENSE_CATEGORY, OTHER_IN_CATEGORY, PARTNER_CATEGORY, VET_CATEGORY,
  billRemaining, feedCashCategory, moneyRemark, parseTagList,
} from "@/lib/money";

const cls = (category: string, amountIn: number, amountOut: number) => classifyCash({ category, amountIn, amountOut });

test("each purpose is counted in the books as the right thing", () => {
  assert.equal(cls(ANIMAL_SALE_CATEGORY.cow, 1, 0), "LIVESTOCK_SALES");
  assert.equal(cls(ANIMAL_SALE_CATEGORY.calf, 1, 0), "LIVESTOCK_SALES");
  assert.equal(cls(PARTNER_CATEGORY, 1, 0), "PARTNER_IN");
  assert.equal(cls(PARTNER_CATEGORY, 0, 1), "PARTNER_OUT");
  assert.equal(cls(OTHER_IN_CATEGORY, 1, 0), "OTHER_INCOME");
  for (const c of Object.values(VET_CATEGORY)) assert.equal(cls(c, 0, 1), "OPEX", c);
  assert.equal(cls(EXPENSE_CATEGORY.general, 0, 1), "OPEX");
  assert.equal(cls(EXPENSE_CATEGORY.fuel, 0, 1), "OPEX");
  assert.equal(cls(EXPENSE_CATEGORY.advance, 0, 1), "OPEX");
  assert.equal(cls(EXPENSE_CATEGORY.capital, 0, 1), "CAPEX");
  assert.equal(cls(feedCashCategory("Silage"), 0, 1), "OPEX");
  assert.equal(cls(feedCashCategory("D. Cad"), 0, 1), "OPEX");
});

test("supplements are filed apart from the main feeds", () => {
  for (const name of ["Wenda", "Silage", "Turi", "Fodder"]) assert.equal(feedCashCategory(name), "Opex Feed", name);
  for (const name of ["D. Cad", "Bypass Fat 99%", "Yeast", "Sodium Bicarbonate", "Salt"]) assert.equal(feedCashCategory(name), "Feed supliment", name);
});

test("tags typed with a payment can be read back by the animal reports", () => {
  assert.deepEqual(parseTagList("47, 50 and t-3 47"), ["47", "50", "T-3"]);
  assert.deepEqual(parseTagList("Tag 47"), ["47"]);
  assert.deepEqual(parseTagList(""), []);
  const remark = moneyRemark("Calf sale", ["137", "140"], "2 paid at farm")!;
  assert.deepEqual(extractSoldTags(remark), ["137", "140"]);
  assert.deepEqual(extractTags(moneyRemark("A.I.", ["47"], null)), ["47"]);
  assert.equal(moneyRemark(null, [], null), null);
});

test("a bill is owed until its payments cover it", () => {
  assert.equal(billRemaining(1000, []), 1000);
  assert.equal(billRemaining(1000, [{ amountOut: 400 }]), 600);
  assert.equal(billRemaining(1000, [{ amountOut: 400 }, { amountOut: 600 }]), 0);
  assert.equal(billRemaining(1000, [{ amountOut: 1200 }]), 0);
});
