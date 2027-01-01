import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getLiveUser } from "@/lib/access";
import { formatRs } from "@/lib/format";
import { withBalances } from "@/lib/cashBooks";
import RecordActions from "@/components/RecordActions";
import { deleteCashBookEntry, updateCashBookEntry } from "../actions";
import AddEntryForm from "./AddEntryForm";

const PAGE_SIZE = 50;

export default async function CashBookPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  if ((await getLiveUser())?.role !== "ADMIN") notFound();
  const { id } = await params;
  const book = await prisma.cashBook.findUnique({ where: { id } });
  if (!book) notFound();

  const all = withBalances(await prisma.cashBookEntry.findMany({ where: { bookId: id } }));
  const cashIn = all.reduce((n, e) => n + e.amountIn, 0);
  const cashOut = all.reduce((n, e) => n + e.amountOut, 0);

  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const found = (q
    ? all.filter((e) => [e.remark, e.party, e.category, e.project, e.enteredBy, String(e.amountIn || e.amountOut)].some((v) => v?.toLowerCase().includes(q)))
    : all
  ).reverse(); // newest first; each row keeps the balance it had
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const rows = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const distinct = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => !!v))].sort();
  const projects = distinct(all.map((e) => e.project));
  const link = (p: number) => `?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;
  const today = new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-neutral-900">{book.name}</h1>
        <Link href="/admin/cash-books" className="link-btn">← All Cash Books</Link>
      </div>

      <div className="grid grid-cols-3 gap-3 rounded-lg border border-neutral-200 bg-white p-4 text-center">
        <div><p className="text-xs text-neutral-500">Cash In</p><p className="font-semibold text-green-700">{formatRs(cashIn)}</p></div>
        <div><p className="text-xs text-neutral-500">Cash Out</p><p className="font-semibold text-red-700">{formatRs(cashOut)}</p></div>
        <div><p className="text-xs text-neutral-500">Balance</p><p className="text-lg font-bold">{formatRs(all.at(-1)?.balance ?? 0)}</p></div>
      </div>

      <AddEntryForm bookId={id} today={today} categories={distinct(all.map((e) => e.category))} projects={projects} />

      <form className="flex gap-2" method="get">
        <input name="q" defaultValue={q} placeholder="Search remark, party, category or amount" className="flex-1 rounded-md border border-neutral-300 px-3 py-2 text-base" />
        <button type="submit" className="rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium">Search</button>
      </form>

      <p className="text-xs text-neutral-500">
        {found.length.toLocaleString()} entries{q ? " match" : ""}, newest first. Page {page} of {pages}.
      </p>

      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-neutral-100 text-xs text-neutral-600">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Date</th>
              <th className="px-3 py-2 text-left font-medium">Details</th>
              <th className="px-3 py-2 text-left font-medium">Category</th>
              <th className="px-3 py-2 text-right font-medium">Cash In</th>
              <th className="px-3 py-2 text-right font-medium">Cash Out</th>
              <th className="px-3 py-2 text-right font-medium">Balance</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const day = e.date.toISOString().slice(0, 10);
              return (
                <tr key={e.id} className="border-t border-neutral-100 align-top">
                  <td className="whitespace-nowrap px-3 py-2">{day}</td>
                  <td className="min-w-56 px-3 py-2">
                    <p className="whitespace-pre-line">{e.remark || "—"}</p>
                    <p className="text-xs text-neutral-400">{[e.party, e.mode, e.project, e.enteredBy && `by ${e.enteredBy}`].filter(Boolean).join(" · ")}</p>
                  </td>
                  <td className="px-3 py-2">{e.category ?? ""}</td>
                  <td className="px-3 py-2 text-right text-green-700">{e.amountIn ? formatRs(e.amountIn) : ""}</td>
                  <td className="px-3 py-2 text-right text-red-700">{e.amountOut ? formatRs(e.amountOut) : ""}</td>
                  <td className="px-3 py-2 text-right font-medium">{formatRs(e.balance)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <RecordActions
                      id={e.id}
                      title={`${day} ${formatRs(e.amountIn || e.amountOut)}`}
                      updateAction={updateCashBookEntry}
                      deleteAction={deleteCashBookEntry}
                      fields={[
                        { name: "direction", label: "Cash In or Out", type: "select", required: true, value: e.amountIn ? "IN" : "OUT", options: [{ value: "IN", label: "Cash In" }, { value: "OUT", label: "Cash Out" }] },
                        { name: "amount", label: "Amount (Rs)", type: "number", step: "0.01", value: String(e.amountIn || e.amountOut), required: true },
                        { name: "date", label: "Date", type: "date", value: day, required: true },
                        { name: "mode", label: "Mode", value: e.mode ?? "" },
                        { name: "party", label: "Party", value: e.party ?? "" },
                        { name: "category", label: "Category", value: e.category ?? "" },
                        ...(projects.length ? [{ name: "project", label: "Project or land", value: e.project ?? "" }] : []),
                        { name: "remark", label: "Remark", type: "textarea" as const, value: e.remark },
                      ]}
                    />
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-neutral-400">No entries found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-between">
        {page > 1 ? <Link href={link(page - 1)} className="link-btn">← Newer</Link> : <span />}
        {page < pages ? <Link href={link(page + 1)} className="link-btn">Older →</Link> : <span />}
      </div>
    </div>
  );
}
