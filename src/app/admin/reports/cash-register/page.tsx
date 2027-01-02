import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { getLiveUser, hasPermission } from "@/lib/access";
import { loadMoneyOptions } from "@/app/entry/money/loadMoneyOptions";
import { MONEY_PURPOSES, RECEIVED } from "@/lib/money";
import { seesPartners } from "@/lib/modules";
import { formatRs, formatDate } from "@/lib/format";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import { periodRange } from "@/lib/reports/herd";
import { resolvePeriod } from "@/lib/period";
import PeriodBar from "@/components/PeriodBar";
import { CLASS_LABEL, classifyCash, isPartnerCategory, isPartnerMoney } from "@/lib/accounting/cashClass";
import CashRegisterTable from "./CashRegisterTable";
import { IN_THE_CASH_REGISTER, withBalances } from "@/lib/cashBooks";

type ModeFilter = "ALL" | "CASH" | "BANK";

function runningBalances(rows: { amountIn: number; amountOut: number }[], opening: number): number[] {
  const out: number[] = [];
  let sum = opening;
  for (const r of rows) {
    sum += r.amountIn - r.amountOut;
    out.push(sum);
  }
  return out;
}

function SummaryBox({ label, value, tone, icon }: { label: string; value: string; tone: "indigo" | "green" | "red"; icon: ReactNode }) {
  const chip = tone === "green" ? "bg-green-100 text-green-700" : tone === "red" ? "bg-red-100 text-red-600" : "bg-indigo-100 text-indigo-600";
  return (
    <div className="flex items-center gap-3 px-5 py-4">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg font-semibold leading-none ${chip}`}>{icon}</span>
      <div className="min-w-0">
        <div className="text-xs font-medium text-neutral-600">{label}</div>
        <div className="text-xl font-semibold text-neutral-900 truncate">{value}</div>
      </div>
    </div>
  );
}

function SummaryBoxes({ opening, totalIn, totalOut }: { opening: number; totalIn: number; totalOut: number }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-neutral-200 rounded-xl divide-neutral-200 [&>*]:border-neutral-200 [&>*:nth-child(odd)]:border-r [&>*:nth-child(-n+2)]:border-b lg:[&>*]:border-b-0 lg:[&>*:not(:last-child)]:border-r">
      <SummaryBox label="Opening Balance" value={formatRs(opening)} tone="indigo" icon={<span className="block h-3 w-3 rounded-full border-2 border-current" />} />
      <SummaryBox label="Cash In" value={formatRs(totalIn)} tone="green" icon="+" />
      <SummaryBox label="Cash Out" value={formatRs(totalOut)} tone="red" icon="−" />
      <SummaryBox label="Net Balance" value={formatRs(opening + totalIn - totalOut)} tone="indigo" icon="=" />
    </div>
  );
}

type BookLine = { key: string; name: string; href: string; entries: number; cashIn: number; cashOut: number; last: Date | null };

const line = (key: string, name: string, href: string, s?: { _count: number; _sum: { amountIn: number | null; amountOut: number | null }; _max: { date: Date | null } }): BookLine =>
  ({ key, name, href, entries: s?._count ?? 0, cashIn: s?._sum.amountIn ?? 0, cashOut: s?._sum.amountOut ?? 0, last: s?._max.date ?? null });

/** The cash books that are not part of the accounts. Admin only. */
async function otherBooks(): Promise<BookLine[]> {
  const [books, sums] = await Promise.all([
    prisma.cashBook.findMany({ where: { name: { notIn: IN_THE_CASH_REGISTER } }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.cashBookEntry.groupBy({ by: ["bookId"], _sum: { amountIn: true, amountOut: true }, _count: true, _max: { date: true } }),
  ]);
  return books.map((b) => line(b.id, b.name, `?book=${b.id}`, sums.find((s) => s.bookId === b.id)));
}

/** Petty cash and the bank account, which make up the accounts. */
async function accountBooks() {
  const sums = await prisma.cashTransaction.groupBy({ by: ["mode"], _sum: { amountIn: true, amountOut: true }, _count: true, _max: { date: true } });
  const books = [line("CASH", "Petty cash", "?mode=CASH", sums.find((s) => s.mode === "CASH")), line("BANK", "Bank", "?mode=BANK", sums.find((s) => s.mode === "BANK"))];
  const add = (pick: (b: BookLine) => number) => books.reduce((n, b) => n + pick(b), 0);
  const both: BookLine = { key: "ALL", name: "Petty cash + Bank", href: "?mode=ALL", entries: add((b) => b.entries), cashIn: add((b) => b.cashIn), cashOut: add((b) => b.cashOut), last: books.map((b) => b.last).sort((a, b) => (b?.getTime() ?? 0) - (a?.getTime() ?? 0))[0] };
  return { books, both };
}

function BookTable({ title, note, rows, total }: { title: string; note: string; rows: BookLine[]; total?: BookLine }) {
  return (
    <section className="flex flex-col gap-2">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">{title}</h2>
        <p className="text-sm text-neutral-500">{note}</p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="min-w-full text-center text-sm">
          <thead className="bg-[#eef1fb] text-xs font-semibold uppercase tracking-wide text-neutral-600">
            <tr>
              {["Cash book", "Entries", "Cash In", "Cash Out", "Balance", "Last entry", ""].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {[...rows, ...(total ? [total] : [])].map((b) => {
              const balance = Math.round((b.cashIn - b.cashOut) * 100) / 100;
              return (
                <tr key={b.key} className={`border-t border-neutral-100 hover:bg-neutral-50 ${total && b.key === total.key ? "bg-neutral-50 font-semibold" : ""}`}>
                  <td className="px-3 py-3"><Link href={b.href} className="font-semibold text-primary underline">{b.name}</Link></td>
                  <td className="px-3 py-3">{b.entries.toLocaleString()}</td>
                  <td className="px-3 py-3 text-green-700">{formatRs(b.cashIn)}</td>
                  <td className="px-3 py-3 text-red-600">{formatRs(b.cashOut)}</td>
                  <td className={`px-3 py-3 font-semibold ${balance < 0 ? "text-red-600" : "text-neutral-900"}`}>{formatRs(balance)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-neutral-500">{formatDate(b.last)}</td>
                  <td className="px-3 py-3"><Link href={b.href} className="link-btn whitespace-nowrap">Open →</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function CashRegisterPage({
  searchParams,
}: {
  /** add, for, customer, employee, bill, month, amount and party: another screen asking for the money form with something already chosen */
  searchParams: Promise<{ period?: string; from?: string; to?: string; mode?: string; book?: string; add?: string; for?: string; customer?: string; employee?: string; bill?: string; month?: string; amount?: string; party?: string }>;
}) {
  const params = await searchParams;
  const { period, from, to } = await resolvePeriod(params, "month");
  const range = periodRange(period, new Date(), from, to);
  const user = await getLiveUser();
  const isAdmin = user?.role === "ADMIN";
  // Anyone but the Admin and the Partners gets the petty cash book only, and a partner entry in it is just an amount
  // ("Owner transfer"), so that the cash in hand still adds up.
  const partners = seesPartners(user?.role);
  const mode: ModeFilter = !partners ? "CASH" : params.mode === "CASH" || params.mode === "BANK" ? params.mode : "ALL";
  const modeWhere = mode === "ALL" ? {} : { mode };

  const books = isAdmin ? await otherBooks() : [];
  const back = <Link href="/admin/reports/cash-register" className="link-btn">← All cash books</Link>;

  // Opening the Cash Book shows every book first. Someone with only the petty cash book goes straight into it.
  if (partners && !params.book && !params.mode && !params.add && !params.bill) {
    const accounts = await accountBooks();
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Cash Book</h1>
          <p className="text-sm text-neutral-500">Choose a book to open.</p>
          <Link href="/entry/bills" className="link-btn mt-2">Bills to Pay</Link>
        </div>
        <BookTable title="In the accounts" note="These feed Profit and Loss and the Balance Sheet." rows={accounts.books} total={accounts.both} />
        {books.length > 0 && <BookTable title="Other books" note="Kept on their own, not counted in the accounts. Only the Admin sees them." rows={books} />}
      </div>
    );
  }

  if (params.book) {
    const book = books.find((b) => b.key === params.book); // empty for anyone but the Admin
    if (!book) notFound();
    const all = withBalances(await prisma.cashBookEntry.findMany({ where: { bookId: book.key } }));
    const earlier = all.filter((e) => e.date < range.start);
    const inPeriod = all.filter((e) => e.date >= range.start && e.date < range.end);
    const distinct = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => !!v))].sort();
    const entries = inPeriod.map((e) => ({
      id: e.id,
      entryNo: e.seq,
      date: e.date.toISOString().slice(0, 10),
      time: e.date.toISOString().slice(11, 19), // the clock time written in the book
      category: e.category ?? "",
      party: e.party,
      mode: e.mode ?? "Cash",
      remark: e.remark,
      projectLand: e.project,
      amountIn: e.amountIn,
      amountOut: e.amountOut,
      balance: e.balance,
      enteredBy: e.enteredBy,
      editedBy: null,
      editedAt: null,
      cls: "",
      clsLabel: "",
      manualClass: null,
    })).reverse();

    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-neutral-900">Cash Book: {book.name}</h1>
            <p className="text-sm text-neutral-500">Kept on its own: not counted in Profit and Loss or the Balance Sheet.</p>
          </div>
          {back}
        </div>
        <PeriodBar period={period} from={from} to={to} extraParams={{ book: book.key }} />
        <CashRegisterTable
          key={book.key}
          book={{ id: book.key, today: farmDateKey(), projects: distinct(all.map((e) => e.project)) }}
          entries={entries}
          categories={distinct(all.map((e) => e.category))}
          vendorNames={distinct(all.map((e) => e.party))}
          isAdmin
          summary={<SummaryBoxes opening={earlier.at(-1)?.balance ?? 0} totalIn={inPeriod.reduce((n, e) => n + e.amountIn, 0)} totalOut={inPeriod.reduce((n, e) => n + e.amountOut, 0)} />}
        />
      </div>
    );
  }

  const [transactions, before, beforeByMode, categoryRows, vendors, moneyOptions] = await Promise.all([
    prisma.cashTransaction.findMany({
      where: { date: { gte: range.start, lt: range.end }, ...modeWhere },
      orderBy: [{ date: "asc" }, { entryNo: "asc" }],
    }),
    prisma.cashTransaction.aggregate({ where: { date: { lt: range.start }, ...modeWhere }, _sum: { amountIn: true, amountOut: true } }),
    prisma.cashTransaction.groupBy({ by: ["mode"], where: { date: { lt: range.start } }, _sum: { amountIn: true, amountOut: true } }),
    prisma.cashTransaction.findMany({ select: { category: true }, distinct: ["category"], orderBy: { category: "asc" } }),
    prisma.vendor.findMany({ where: { active: true }, select: { name: true }, orderBy: { name: "asc" } }),
    user && hasPermission(user, "financial", "CREATE") ? loadMoneyOptions(user.role) : null,
  ]);

  const editorIds = [...new Set(transactions.map((t) => t.updatedById).filter((x): x is string => !!x))];
  const editors = editorIds.length ? await prisma.user.findMany({ where: { id: { in: editorIds } }, select: { id: true, name: true } }) : [];
  const editorName = new Map(editors.map((u) => [u.id, u.name]));

  const purpose = MONEY_PURPOSES.find((p) => p === params.for);
  const addOpen = params.bill || params.add === "out" ? ("OUT" as const) : params.add === "in" || (purpose && RECEIVED.some((r) => r.key === purpose)) ? ("IN" as const) : undefined;
  const money = moneyOptions
    ? {
        options: moneyOptions,
        defaultMode: mode === "BANK" ? ("BANK" as const) : ("CASH" as const),
        open: addOpen,
        start: { purpose, customer: params.customer, employeeId: params.employee, billId: params.bill, forMonth: params.month, amount: Number(params.amount) || undefined, party: params.party },
      }
    : undefined;

  const categories = categoryRows.map((r) => r.category).filter((c) => partners || !isPartnerCategory(c));
  const vendorNames = vendors.map((v) => v.name);

  const opening = (before._sum.amountIn ?? 0) - (before._sum.amountOut ?? 0);
  const totalIn = transactions.reduce((n, t) => n + t.amountIn, 0);
  const totalOut = transactions.reduce((n, t) => n + t.amountOut, 0);

  // Same-day entries run in the order they were recorded (time, then entry number), so the running balance
  // reads like a bank statement. The newest entry is shown first.
  const ordered = [...transactions].sort((a, b) => (a.date.getTime() - b.date.getTime()) || (a.time ?? "").localeCompare(b.time ?? "") || a.entryNo - b.entryNo);
  const balances = runningBalances(ordered, opening);
  const rows = ordered.map((t, i) => {
    const cls = classifyCash(t);
    const row = {
      id: t.id,
      entryNo: t.entryNo,
      date: t.date.toISOString().slice(0, 10),
      time: t.time,
      category: t.category,
      party: t.party,
      mode: t.mode,
      remark: t.remark,
      projectLand: t.projectLand,
      amountIn: t.amountIn,
      amountOut: t.amountOut,
      balance: balances[i],
      enteredBy: t.enteredBy,
      editedBy: t.updatedById ? editorName.get(t.updatedById) ?? "a user" : null,
      editedAt: t.updatedAt ? t.updatedAt.toISOString() : null,
      cls,
      clsLabel: CLASS_LABEL[cls],
      manualClass: t.accountClass as string | null,
      locked: false,
    };
    if (partners || !isPartnerMoney(cls)) return { ...row, cls: row.cls as string };
    return { ...row, category: "Owner transfer", party: null, remark: null, projectLand: null, enteredBy: null, editedBy: null, editedAt: null, cls: "OWNER", clsLabel: "", manualClass: null, locked: true };
  }).reverse();

  const openingOf = (m: "CASH" | "BANK") => {
    const g = beforeByMode.find((x) => x.mode === m);
    return (g?._sum.amountIn ?? 0) - (g?._sum.amountOut ?? 0);
  };

  const summary = (
    <div className="flex flex-col gap-2">
    <SummaryBoxes opening={opening} totalIn={totalIn} totalOut={totalOut} />
    {partners && mode === "ALL" && (
      <p className="text-xs text-neutral-500">
        This adds the petty cash book and the Meezan bank account: opening {formatRs(openingOf("CASH"))} petty cash + {formatRs(openingOf("BANK"))} bank.
        Open <b>Petty cash</b> on its own to compare with the CashBook petty cash book.
      </p>
    )}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Cash Book{partners ? `: ${mode === "CASH" ? "Petty cash" : mode === "BANK" ? "Bank" : "Petty cash + Bank"}` : ""}</h1>
          <p className="text-sm text-neutral-500">{partners ? "Every cash and bank transaction, who recorded it and when." : "Every petty cash transaction, who recorded it and when."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {money && <Link href="/entry/bills" className="link-btn">Bills to Pay</Link>}
          {partners && back}
        </div>
      </div>
      <PeriodBar period={period} from={from} to={to} extraParams={{ mode }} />

      <CashRegisterTable
        key={mode}
        entries={rows}
        categories={categories}
        vendorNames={vendorNames}
        money={money}
        isAdmin={isAdmin}
        deleteNeedsApproval={!isAdmin}
        summary={summary}
      />
    </div>
  );
}
