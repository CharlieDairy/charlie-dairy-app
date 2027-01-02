// Maps a path to the granular permission module (see src/lib/permissions.ts;
// the menu in src/lib/nav.ts is arranged separately) it requires VIEW on. Used by:
// middleware.ts (coarse, JWT-based first-pass gate) and entry/page.tsx
// (tile filtering). The authoritative, live per-action check for writes
// happens in each server action via requirePermission() (src/lib/access.ts)
// -- this file only decides "is this path even reachable at all".
//
// Longest-prefix match wins, so list more specific paths before their
// parents isn't required here since none of these overlap as prefixes of
// each other.
import type { PermissionModuleKey } from "@/lib/permissions";

export type { PermissionModuleKey as ModuleName };

const PATH_MODULES: { prefix: string; module: PermissionModuleKey }[] = [
  { prefix: "/admin/cows", module: "herd" },
  { prefix: "/admin/reports/breeding", module: "breeding" },
  { prefix: "/entry/breeding", module: "breeding" },
  { prefix: "/admin/reports/health", module: "health" },
  { prefix: "/admin/health", module: "health" },
  { prefix: "/entry/health", module: "health" },
  { prefix: "/admin/reports/herd", module: "milk" }, // "Milk Production by Cow" report
  { prefix: "/admin/reports/milk-analytics", module: "milk" },
  { prefix: "/admin/reports/reconciliation", module: "milk" },
  { prefix: "/admin/reports/milk-sales", module: "milk" },
  { prefix: "/admin/customers", module: "milk" },
  { prefix: "/entry/milking", module: "milk" },
  { prefix: "/entry/milk-sale", module: "milk" },
  { prefix: "/entry/milk-usage", module: "milk" },
  { prefix: "/entry/daily", module: "milk" },
  { prefix: "/admin/reports/weight", module: "weight" },
  { prefix: "/admin/weight", module: "weight" },
  { prefix: "/entry/weight", module: "weight" },
  { prefix: "/admin/reports/feed", module: "feed" },
  { prefix: "/admin/feed", module: "feed" },
  { prefix: "/entry/feed", module: "feed" },
  { prefix: "/admin/capital", module: "financial" },
  { prefix: "/admin/assets", module: "financial" },
  { prefix: "/admin/agri-land", module: "financial" },
  { prefix: "/admin/vendors", module: "financial" },
  { prefix: "/admin/reports/pl", module: "financial" },
  { prefix: "/admin/reports/cashflow", module: "financial" },
  { prefix: "/admin/reports/balance-sheet", module: "financial" },
  { prefix: "/admin/reports/expense-breakdown", module: "financial" },
  { prefix: "/admin/reports/ar-aging", module: "financial" },
  { prefix: "/entry/cash", module: "financial" },
  { prefix: "/entry/money", module: "financial" },
  { prefix: "/entry/bills", module: "financial" },
  { prefix: "/admin/reports/cash-register", module: "financial" },
  { prefix: "/admin/reports/animal-pnl", module: "financial" },
  { prefix: "/admin/team", module: "team" },
  { prefix: "/entry/team", module: "team" },
  { prefix: "/admin/users", module: "admin" },
  { prefix: "/admin/cash-books", module: "admin" },
  { prefix: "/admin/master-data", module: "admin" },
  { prefix: "/admin/bulk", module: "admin" },
  { prefix: "/admin/audit-log", module: "admin" },
  { prefix: "/admin/backups", module: "admin" },
  { prefix: "/admin/approvals", module: "admin" },
  { prefix: "/admin/activity", module: "admin" },
  { prefix: "/admin/reminder-settings", module: "admin" },
];

/** MANAGER is not a stored role: it is an Editor the Admin has given all screens (User.fullAccess). */
export type AppRole = "ADMIN" | "EDITOR" | "VIEWER" | "PARTNER" | "MANAGER";

/** The name under which a user's screens are decided. */
export function accessKey(role: string, fullAccess: boolean | undefined): string {
  return role === "EDITOR" && fullAccess ? "MANAGER" : role;
}

// What even a manager with all screens can't open: who may sign in, deciding on their own delete requests, the daily
// notice about their own entries, anything that copies out or replaces the data in bulk, and the Audit Log (it shows
// every change, partner money included).
const ADMIN_KEEPS_PREFIXES = ["/admin/cash-books", "/admin/agri-land", "/admin/users", "/admin/approvals", "/admin/activity", "/admin/bulk", "/admin/backups", "/admin/audit-log"];

// The Balance Sheet is the Admin's alone (owner's rule, 25 Dec 2026): not a manager's, not a partner's.
const BALANCE_SHEET_PREFIXES = ["/admin/reports/balance-sheet"];

// Partner information (who put in or took out what): the Admin and the Partners only, so closed to a manager too.
const PARTNER_PAGE_PREFIXES = ["/admin/capital", "/admin/reports/cashflow"];

/** May this user see partner money, wherever it appears? */
export function seesPartners(role: string | undefined): boolean {
  return role === "ADMIN" || role === "PARTNER";
}

// Pages only an Admin may open. Editors and View-Only users get everything
// else (read for View Only; read/write/edit/delete for Editors) but never the
// Admin panel, P&L, Balance Sheet, Capital Ledger, Assets or Cash Flow.
// Closed to everyone except the Admin, Partners included: the Admin panel, plus the per-animal P&L.
const ADMIN_PANEL_PREFIXES = ["/admin/cash-books", "/admin/agri-land", "/admin/users", "/admin/master-data", "/admin/bulk", "/admin/audit-log", "/admin/backups", "/admin/approvals", "/admin/activity", "/admin/reminder-settings", "/admin/reports/animal-pnl"];

// The other finance statements: closed to Editors and View Only users, open (to read) to Partners.
const FINANCE_STATEMENT_PREFIXES = [
  "/admin/reports/pl",
  "/admin/reports/cashflow",
  "/admin/capital",
  "/admin/assets",
];

const matches = (list: string[], pathname: string) => list.some((p) => pathname === p || pathname.startsWith(p + "/"));

export function isAdminPanelPath(pathname: string): boolean {
  return matches(ADMIN_PANEL_PREFIXES, pathname) || matches(BALANCE_SHEET_PREFIXES, pathname);
}

export function isAdminOnlyPath(pathname: string): boolean {
  return isAdminPanelPath(pathname) || matches(FINANCE_STATEMENT_PREFIXES, pathname);
}

// A View-Only user can't use any data-entry form or "add" page -- they read
// the same information through the reports and lists instead.
export function isWritePath(pathname: string): boolean {
  return (
    pathname === "/entry" ||
    pathname.startsWith("/entry/") ||
    ["/admin/cows/add", "/admin/cows/import", "/admin/team/add"].some((p) => pathname === p)
  );
}

/** Where a user lands after sign-in: Editors work from the data-entry menu; Admin and View Only from the dashboard. */
export function homeFor(role: string | undefined): string {
  return role === "EDITOR" || role === "MANAGER" ? "/entry" : "/admin";
}

/** True if a signed-in user with this role may open this path at all. */
export function roleCanOpenPath(role: string | undefined, pathname: string): boolean {
  if (role === "ADMIN") return true;
  if (role === "MANAGER") return !matches([...ADMIN_KEEPS_PREFIXES, ...BALANCE_SHEET_PREFIXES, ...PARTNER_PAGE_PREFIXES], pathname);
  if (role === "PARTNER") return !isAdminPanelPath(pathname) && !isWritePath(pathname);
  if (isAdminOnlyPath(pathname)) return false;
  if (role === "VIEWER" && isWritePath(pathname)) return false;
  return role === "EDITOR" || role === "VIEWER";
}

/** Returns the permission module a given path requires VIEW on, or null if it needs none (e.g. the dashboard itself). */
export function moduleForPath(pathname: string): PermissionModuleKey | null {
  const match = PATH_MODULES.find((p) => pathname === p.prefix || pathname.startsWith(p.prefix + "/"));
  return match?.module ?? null;
}
