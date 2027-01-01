import test from "node:test";
import assert from "node:assert/strict";
import { accessKey, roleCanOpenPath, homeFor, seesPartners } from "./modules";

const ADMIN_PANEL = ["/admin/cash-books", "/admin/users", "/admin/master-data", "/admin/bulk", "/admin/audit-log", "/admin/backups"];
const ADMIN_ONLY_REPORTS = ["/admin/reports/animal-pnl"];
const STATEMENTS = ["/admin/reports/pl", "/admin/reports/cashflow", "/admin/capital", "/admin/assets"];
const BALANCE_SHEET = "/admin/reports/balance-sheet";

test("Admin opens everything", () => {
  for (const p of [...ADMIN_PANEL, ...STATEMENTS, "/entry/cash"]) assert.equal(roleCanOpenPath("ADMIN", p), true, p);
});

test("Editor and View Only are shut out of the Admin panel and the finance statements", () => {
  for (const role of ["EDITOR", "VIEWER"]) for (const p of [...ADMIN_PANEL, ...STATEMENTS]) assert.equal(roleCanOpenPath(role, p), false, `${role} ${p}`);
});

test("View Only cannot open data-entry pages, Editor can", () => {
  assert.equal(roleCanOpenPath("VIEWER", "/entry/cash"), false);
  assert.equal(roleCanOpenPath("EDITOR", "/entry/cash"), true);
});

test("Partner reads everything except the Admin panel and cannot open data-entry pages", () => {
  for (const p of STATEMENTS) assert.equal(roleCanOpenPath("PARTNER", p), true, p);
  for (const p of ADMIN_PANEL) assert.equal(roleCanOpenPath("PARTNER", p), false, p);
  for (const p of ["/admin/reports/cash-register", "/admin/cows", "/admin/reports/milk-sales", "/admin/watch"]) assert.equal(roleCanOpenPath("PARTNER", p), true, p);
  assert.equal(roleCanOpenPath("PARTNER", "/entry/cash"), false);
  assert.equal(roleCanOpenPath("PARTNER", "/admin/cows/add"), false);
});

test("The Balance Sheet is the Admin's alone", () => {
  assert.equal(roleCanOpenPath("ADMIN", BALANCE_SHEET), true);
  for (const role of ["MANAGER", "EDITOR", "VIEWER", "PARTNER"]) assert.equal(roleCanOpenPath(role, BALANCE_SHEET), false, role);
});

test("Partner information is for the Admin and the Partners", () => {
  for (const p of ["/admin/capital", "/admin/reports/cashflow"]) {
    assert.equal(roleCanOpenPath("MANAGER", p), false, p);
    assert.equal(roleCanOpenPath("PARTNER", p), true, p);
  }
  assert.deepEqual(["ADMIN", "PARTNER", "MANAGER", "EDITOR", "VIEWER", undefined].map(seesPartners), [true, true, false, false, false, false]);
});

test("The Animal P&L is for the Admin only", () => {
  assert.equal(roleCanOpenPath("ADMIN", ADMIN_ONLY_REPORTS[0]), true);
  for (const role of ["EDITOR", "VIEWER", "PARTNER"]) assert.equal(roleCanOpenPath(role, ADMIN_ONLY_REPORTS[0]), false, role);
});

test("A manager with all screens sees finance and settings, not the Admin's own screens", () => {
  assert.equal(accessKey("EDITOR", true), "MANAGER");
  assert.equal(accessKey("EDITOR", false), "EDITOR");
  // the switch only means something on an Editor
  assert.equal(accessKey("VIEWER", true), "VIEWER");
  assert.equal(accessKey("PARTNER", true), "PARTNER");
  for (const path of ["/admin/reports/pl", "/admin/assets", "/admin/master-data", "/admin/reminder-settings", "/entry/cash", ADMIN_ONLY_REPORTS[0]]) {
    assert.equal(roleCanOpenPath("MANAGER", path), true, path);
  }
  for (const path of ["/admin/users", "/admin/approvals", "/admin/activity", "/admin/bulk", "/admin/backups", "/admin/audit-log"]) {
    assert.equal(roleCanOpenPath("MANAGER", path), false, path);
  }
  assert.equal(homeFor("MANAGER"), "/entry");
});

test("Partners land on the dashboard", () => {
  assert.equal(homeFor("PARTNER"), "/admin");
});
