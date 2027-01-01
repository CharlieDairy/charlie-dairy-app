import { roleCanOpenPath } from "@/lib/modules";

export type NavItem = {
  href: string;
  label: string;
  /** small heading inside a section; items with the same group sit together */
  group?: string;
  /** left out of the menu (not in use); still opens, and is listed on the Hidden Screens page */
  hidden?: boolean;
  /** reports shown together: one menu entry, each report a tab across the top of the page */
  tabs?: { href: string; label: string }[];
};
// `key` only names the menu item (icon, open/closed state). Who may open a page is decided by modules.ts.
export type NavSection = { key: string; label: string; items: NavItem[] };

// Single source of truth for the app's navigation: six items, arranged the way the day's work goes rather than by
// record type. Today (what to do and record), Animals, Stock, Money, Reports and Settings.
export const NAV_SECTIONS: NavSection[] = [
  {
    key: "today",
    label: "Today",
    items: [
      { href: "/entry", label: "Today" },
      { href: "/entry/daily", label: "Day Sheet" },
      { href: "/admin", label: "Dashboard" },
      { href: "/admin/watch", label: "Farm Watch" },
      { href: "/admin/activity", label: "Farm Manager Activity" },
      { href: "/admin/approvals", label: "Delete Approvals" },
      { href: "/entry/milking", label: "Milking Register", group: "Correct a record" },
      { href: "/entry/milk-sale", label: "Milk Sale Entry", group: "Correct a record" },
    ],
  },
  {
    key: "animals",
    label: "Animals",
    items: [
      { href: "/entry/animal", label: "Animal Event" },
      { href: "/admin/cows", label: "Herd List" },
      { href: "/entry/breeding/board", label: "Breeding Board" },
      { href: "/admin/cows/add", label: "Add Animal" },
      // replaced by Animal Event; they still open from Hidden Screens
      { href: "/entry/breeding/reproduction", label: "Heat, A.I. and PD forms", hidden: true },
      { href: "/entry/breeding/calving", label: "Calving form", hidden: true },
      { href: "/entry/health/treatment", label: "Treatment form", hidden: true },
      { href: "/entry/health/vaccination", label: "Vaccination form", hidden: true },
      { href: "/entry/weight", label: "Weight form", hidden: true },
    ],
  },
  {
    key: "stock",
    label: "Stock",
    items: [
      { href: "/admin/reports/feed", label: "Feed Stock" },
      { href: "/entry/feed", label: "Feed Entry" },
      { href: "/admin/health/medicines/stock", label: "Medicine Stock" },
    ],
  },
  {
    key: "money",
    label: "Money",
    items: [
      { href: "/entry/money", label: "Money Entry" },
      { href: "/entry/bills", label: "Bills to Pay" },
      { href: "/admin/reports/cash-register", label: "Cash Book" },
      { href: "/admin/customers", label: "Customers" },
      { href: "/admin/reports/milk-sales", label: "Milk Sales" },
      { href: "/admin/vendors", label: "Suppliers" },
      { href: "/admin/team", label: "Employees" },
      { href: "/admin/capital", label: "Partner Capital" },
      { href: "/admin/assets", label: "Assets" },
      // replaced by Money Entry; they still open from Hidden Screens
      { href: "/entry/cash", label: "Cash form", hidden: true },
      { href: "/entry/team/salary", label: "Salary form", hidden: true },
    ],
  },
  {
    key: "reports",
    label: "Reports",
    items: [
      {
        href: "/admin/reports/herd",
        label: "Milk Reports",
        tabs: [
          { href: "/admin/reports/herd", label: "By Cow" },
          { href: "/admin/reports/milk-analytics", label: "Analytics" },
          { href: "/admin/reports/reconciliation", label: "Reconciliation" },
        ],
      },
      {
        href: "/admin/reports/breeding",
        label: "Herd Reports",
        tabs: [
          { href: "/admin/reports/breeding", label: "Breeding" },
          { href: "/admin/reports/health", label: "Health" },
          { href: "/admin/reports/weight", label: "Weight" },
        ],
      },
      {
        href: "/admin/reports/pl",
        label: "Finance Reports",
        tabs: [
          { href: "/admin/reports/pl", label: "Profit and Loss" },
          { href: "/admin/reports/cashflow", label: "Cash Flow" },
          { href: "/admin/reports/balance-sheet", label: "Balance Sheet" },
          { href: "/admin/reports/expense-breakdown", label: "Expenses" },
          { href: "/admin/reports/animal-pnl", label: "By Animal" },
          { href: "/admin/reports/ar-aging", label: "Customers Owe" },
        ],
      },
    ],
  },
  {
    key: "settings",
    label: "Settings",
    items: [
      { href: "/admin/users", label: "Users & Access" },
      { href: "/admin/master-data", label: "Master Data" },
      { href: "/admin/reminder-settings", label: "Reminder Settings" },
      { href: "/admin/team/add", label: "Add Employee" },
      { href: "/admin/feed/items", label: "Feed List", group: "Lists" },
      { href: "/admin/health/vaccines", label: "Vaccines", group: "Lists" },
      { href: "/admin/health/medicines", label: "Medicines", group: "Lists" },
      { href: "/admin/health/schedules", label: "Health Schedules", group: "Lists" },
      { href: "/admin/weight/standards", label: "Weight Standards", group: "Lists" },
      { href: "/admin/health/targets", label: "Production Targets", group: "Lists" },
      { href: "/admin/bulk", label: "Bulk Data", group: "Data" },
      { href: "/admin/cows/import", label: "Import Animals", group: "Data" },
      { href: "/admin/backups", label: "Cloud Backups", group: "Data" },
      { href: "/admin/audit-log", label: "Audit Log", group: "Data" },
      { href: "/admin/more-screens", label: "Hidden Screens", group: "Data" },
      // not in use: no menu entry, but still reachable from Hidden Screens
      { href: "/entry/team/attendance", label: "Attendance", hidden: true },
      { href: "/entry/team/mark-absence", label: "Mark Absence", hidden: true },
      { href: "/admin/team/attendance-calendar", label: "Attendance Calendar", hidden: true },
      { href: "/admin/team/attendance-reports", label: "Attendance Reports", hidden: true },
      { href: "/admin/health/scoring", label: "Health Score Dashboard", hidden: true },
      { href: "/admin/health/scoring/setup", label: "Health Score Setup", hidden: true },
      { href: "/admin/cows/custom-fields", label: "Animal Custom Fields", hidden: true },
    ],
  },
];

// "/admin" and "/entry" are pages of their own, not the parents of everything under them.
export function isWithin(pathname: string, href: string): boolean {
  if (href === "/admin" || href === "/entry") return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}

/** Every page a menu entry leads to: itself, or each of its report tabs. */
export const pagesOf = (item: NavItem): string[] => item.tabs?.map((t) => t.href) ?? [item.href];

/** The menu item a page belongs to (the most specific one), or undefined. */
export function findNavItem(pathname: string): { section: NavSection; item: NavItem } | undefined {
  return NAV_SECTIONS.flatMap((section) => section.items.flatMap((item) => pagesOf(item).map((page) => ({ section, item, page }))))
    .filter(({ page }) => isWithin(pathname, page))
    .sort((a, b) => b.page.length - a.page.length)[0];
}

/** A menu entry as this role sees it: only the tabs it may open, and leading to the first of them. */
function forRole(role: string, item: NavItem): NavItem | null {
  if (!item.tabs) return roleCanOpenPath(role, item.href) ? item : null;
  const tabs = item.tabs.filter((t) => roleCanOpenPath(role, t.href));
  return tabs.length ? { ...item, href: tabs[0].href, tabs } : null;
}

/** The tab rows of the report pages, as this role sees them. */
export function reportGroups(role: string): { label: string; tabs: { href: string; label: string }[] }[] {
  return NAV_SECTIONS.flatMap((s) => s.items)
    .filter((i) => i.tabs)
    .flatMap((i) => {
      const seen = forRole(role, i);
      return seen?.tabs ? [{ label: seen.label, tabs: seen.tabs }] : [];
    });
}

// The menu for a role: every page the role may actually open (see roleCanOpenPath in modules.ts), without the hidden
// ones; empty sections drop out. The Farm Manager's home is "Today", so they get no Dashboard link.
export function visibleSections(role: string): NavSection[] {
  const listed = (i: NavItem) => {
    if (i.hidden || (role === "EDITOR" && i.href === "/admin")) return [];
    const seen = forRole(role, i);
    return seen ? [seen] : [];
  };
  return NAV_SECTIONS.map((s) => ({ ...s, items: s.items.flatMap(listed) })).filter((s) => s.items.length > 0);
}

/** The screens opened most, listed at the very top of the menu, above the sections (the owner's order). */
const TOP_SCREENS = ["/admin", "/entry/daily", "/admin/watch", "/admin/reports/cash-register"];

/** The menu as it is drawn: the top screens first, then the sections without them. */
export function menuFor(role: string): { top: NavItem[]; sections: NavSection[] } {
  const seen = visibleSections(role);
  const all = seen.flatMap((s) => s.items);
  return {
    top: TOP_SCREENS.flatMap((href) => all.filter((i) => i.href === href)),
    sections: seen.map((s) => ({ ...s, items: s.items.filter((i) => !TOP_SCREENS.includes(i.href)) })).filter((s) => s.items.length > 0),
  };
}

/** Screens left out of the menu that this role may still open. */
export function hiddenScreens(role: string): NavItem[] {
  return NAV_SECTIONS.flatMap((s) => s.items).filter((i) => i.hidden && roleCanOpenPath(role, i.href));
}
