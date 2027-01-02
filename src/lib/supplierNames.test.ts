import { test } from "node:test";
import assert from "node:assert/strict";
import { supplierFromRemark } from "./supplierNames";

const of = (remark: string, category = "Opex Feed") => supplierFromRemark(remark, category);

test("the supplier is read from the remark, only when the remark names one", () => {
  assert.equal(of("Suncrop Wanda payment of 22-06-26"), "Suncrop Wanda");
  assert.equal(of("Payment of Adam Wanda 04-11-26"), "Adam Wanda");
  assert.equal(of("Wanda payment of 17-03-25"), "Wanda supplier (not named)");
  assert.equal(of("Supliment payment of April", "Feed supliment"), "Supplement supplier");
  assert.equal(of("Silage purchased 980 Maund", "Opex Feed"), "Silage supplier");
  assert.equal(of("Tori purchase 7465 kg"), "Wheat straw supplier");
  assert.equal(of("Payment To Landlord for land lease", "Agri Land lease"), "Agri land landlord");
  assert.equal(of("Dr. Ammar salary 2 months Mar & Apr", "Opex Salaries"), "Dr Ammar");
});

test("carriage, transfers, mistakes and staff pay are not supplier payments", () => {
  for (const remark of ["Wanda carriage 2 time", "Supliment cargo charges", "Bucket for calfs, milk and wanda", "Sailage unloading and Rent etc", "Petrol", "Transfer to Agri Expence book For Fodder etc", "Wrong entery in petty cash.... Cash for Sailage by Abid sb"]) {
    assert.equal(of(remark), null, remark);
  }
  assert.equal(of("Hakeem salary of September", "Advance Salary"), null);
  assert.equal(of("", "Opex"), null);
});
