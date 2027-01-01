import test from "node:test";
import assert from "node:assert/strict";
import { ownChoice } from "./money";

test("a category that updates another record cannot be typed by hand", () => {
  assert.equal(ownChoice("Cash sale proceed for Milk", "IN"), "Milk money");
  assert.equal(ownChoice("milk sale payment", "IN"), "Milk money");
  assert.equal(ownChoice("Opex Feed", "OUT"), "Feed or supplement");
  assert.equal(ownChoice("Opex Salaries ", "OUT"), "Salary");
  assert.equal(ownChoice("Cash from Company", "OUT"), "To a partner");
});

test("other categories stay free to file by hand", () => {
  for (const c of ["Loan", "Correction", "Opex", "A.I"]) assert.equal(ownChoice(c, "OUT"), null, c);
  assert.equal(ownChoice("A.I", "IN"), null);
});
