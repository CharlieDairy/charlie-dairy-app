"use client";

import Link from "next/link";
import DataTable, { type DataTableColumn } from "@/components/DataTable";
import { formatRs, formatDate } from "@/lib/format";
import type { BookLine } from "@/lib/vendorBook";

const day = (date: string) => formatDate(new Date(`${date}T00:00:00.000Z`));
const amount = (n: number) => (n ? formatRs(n) : "—");

/** The running ledger, newest first. The running figures belong to each line, so searching does not change them. */
export default function VendorBookTable({ lines, ids }: { lines: BookLine[]; /** supplier name to page id; leave out on a supplier's own page */ ids?: Record<string, string> }) {
  const columns: DataTableColumn<BookLine>[] = [
    { key: "date", header: "Date", align: "center", render: (l) => <span className="whitespace-nowrap">{day(l.date)}</span> },
    ...(ids
      ? [{ key: "supplier", header: "Supplier", align: "center" as const, render: (l: BookLine) => <Link href={`/admin/vendors/${ids[l.supplier]}`} className="text-primary hover:underline">{l.supplier}</Link> }]
      : []),
    { key: "details", header: "Details", render: (l) => l.details },
    { key: "entry", header: "Cash Book", align: "center", render: (l) => (l.entryNo ? <span className="whitespace-nowrap">#{l.entryNo} · {l.account}</span> : "Bill") },
    { key: "bill", header: "Bill", align: "center", render: (l) => <span className="whitespace-nowrap">{amount(l.bill)}</span> },
    { key: "paid", header: "Paid", align: "center", render: (l) => <span className="whitespace-nowrap">{amount(l.paid)}</span> },
    { key: "owed", header: "Balance owed", align: "center", render: (l) => <span className={`whitespace-nowrap font-semibold ${l.owed > 0 ? "text-red-700" : ""}`}>{formatRs(l.owed)}</span> },
    { key: "total", header: "Total paid", align: "center", render: (l) => <span className="whitespace-nowrap">{formatRs(l.totalPaid)}</span> },
  ];

  return (
    <DataTable
      data={[...lines].reverse()}
      columns={columns}
      rowKey={(l) => l.id}
      // a supplier's own page shows the whole ledger at once; the ledger of all suppliers is paged
      pageSize={ids ? 50 : Math.max(1, lines.length)}
      searchPlaceholder="Search supplier, details, date or #"
      searchFn={(l, q) => [l.supplier, l.details, day(l.date), `#${l.entryNo ?? ""}`, String(l.paid || l.bill)].join(" ").toLowerCase().includes(q.toLowerCase())}
      emptyMessage="No entries."
    />
  );
}
