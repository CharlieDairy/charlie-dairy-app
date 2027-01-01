import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { NAV_SECTIONS, findNavItem, hiddenScreens, menuFor, pagesOf, reportGroups, visibleSections } from "./nav";

const items = NAV_SECTIONS.flatMap((s) => s.items);
const app = path.join(process.cwd(), "src", "app");
const menu = (role: string) => visibleSections(role).flatMap((s) => s.items.flatMap(pagesOf));
const pagesListed = items.flatMap(pagesOf);

test("the menu has six items", () => {
  assert.deepEqual(visibleSections("ADMIN").map((s) => s.label), ["Today", "Animals", "Stock", "Money", "Reports", "Settings"]);
});

test("every menu entry points at a real page, once", () => {
  assert.equal(new Set(pagesListed).size, pagesListed.length);
  for (const p of pagesListed) assert.ok(existsSync(path.join(app, p, "page.tsx")), p);
});

test("every screen under /admin and /entry is in the menu or in the hidden list", () => {
  // pages reached from inside another screen rather than from the menu
  const inner = ["/entry/milk-usage", "/admin/reports/milk-sales/invoice"];
  // old addresses that only forward to the one screen that does the job now
  inner.push("/admin/cash-books", "/entry/money", "/entry/cash", "/entry/team/salary", "/entry/team/mark-absence", "/entry/milk-sale", "/entry/feed", "/entry/weight", "/entry/health/treatment", "/entry/health/vaccination");
  inner.push(...["reproduction", "ai", "heat", "pregnancy-check", "calving"].map((p) => `/entry/breeding/${p}`));
  const pages = ["admin", "entry"].flatMap((root) =>
    (readdirSync(path.join(app, root), { recursive: true }) as string[])
      .map((f) => `${root}/${f.replaceAll("\\", "/")}`)
      .filter((f) => f.endsWith("/page.tsx") && !f.includes("["))
      .map((f) => "/" + f.slice(0, -"/page.tsx".length)),
  );
  pages.push("/admin", "/entry");
  for (const p of pages) if (!inner.includes(p)) assert.ok(pagesListed.includes(p), `${p} is not reachable`);
});

test("hidden screens stay out of the menu and are listed for those who may open them", () => {
  assert.ok(!menu("ADMIN").includes("/entry/team/attendance"));
  assert.ok(hiddenScreens("ADMIN").some((i) => i.href === "/entry/team/attendance"));
  assert.ok(!hiddenScreens("VIEWER").some((i) => i.href === "/entry/team/attendance"));
});

test("the Farm Manager gets no finance statements, admin screens or Dashboard link", () => {
  const shown = menu("EDITOR");
  for (const p of ["/admin", "/admin/users", "/admin/approvals", "/admin/reports/pl", "/admin/capital", "/admin/reports/animal-pnl"]) {
    assert.ok(!shown.includes(p), p);
  }
  for (const p of ["/entry/daily", "/entry", "/admin/reports/cash-register", "/admin/cows", "/admin/reports/feed"]) assert.ok(shown.includes(p), p);
});

test("View Only and Partner get no entry forms", () => {
  for (const role of ["VIEWER", "PARTNER"]) assert.ok(menu(role).every((p) => !p.startsWith("/entry")), role);
});

test("reports are three menu entries, each with only the tabs the role may open", () => {
  assert.deepEqual(visibleSections("ADMIN").find((s) => s.label === "Reports")!.items.map((i) => i.label), ["Milk Reports", "Herd Reports", "Finance Reports"]);
  const finance = (role: string) => reportGroups(role).find((g) => g.label === "Finance Reports")!.tabs.map((t) => t.label);
  assert.equal(finance("ADMIN").length, 6);
  assert.deepEqual(finance("EDITOR"), ["Expenses", "Customers Owe"]);
  assert.ok(!finance("PARTNER").includes("By Animal"));
  const editorEntry = visibleSections("EDITOR").flatMap((s) => s.items).find((i) => i.label === "Finance Reports")!;
  assert.equal(editorEntry.href, "/admin/reports/expense-breakdown");
});

test("a page belongs to its most specific menu entry", () => {
  assert.equal(findNavItem("/admin/reports/cashflow")?.item.label, "Finance Reports");
  assert.equal(findNavItem("/admin/reports/health")?.item.label, "Herd Reports");
  assert.equal(findNavItem("/admin/cows/add")?.item.label, "Add Animal");
  assert.equal(findNavItem("/admin/cows/123")?.item.label, "Herd List");
  assert.equal(findNavItem("/admin/health/medicines/stock")?.section.label, "Stock");
  assert.equal(findNavItem("/admin/nowhere"), undefined);
});

test("Dashboard, Day Sheet, Farm Watch and Cash Book sit at the top of the menu, and only there", () => {
  const admin = menuFor("ADMIN");
  assert.deepEqual(admin.top.map((i) => i.label), ["Dashboard", "Day Sheet", "Farm Watch", "Cash Book"]);
  const below = admin.sections.flatMap((s) => s.items.map((i) => i.label));
  for (const i of admin.top) assert.ok(!below.includes(i.label), i.label);
  assert.ok(!menuFor("EDITOR").top.some((i) => i.label === "Dashboard"));
});
