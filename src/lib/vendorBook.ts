// The supplier ledger: every bill bought on credit and every Cash Book payment to a supplier, in date order with
// running figures. A payment with no bill behind it was paid on the spot, so it counts as billed and paid at once and
// leaves the balance owed unchanged.

export type BookBill = { id: string; date: Date; supplier: string; category: string; description: string | null; amount: number };
export type BookPayment = { id: string; entryNo: number; date: Date; party: string; category: string; mode: string; remark: string | null; amountOut: number; billId: string | null };

export type BookLine = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  supplier: string;
  details: string;
  account: "Petty cash" | "Bank" | "";
  entryNo: number | null;
  bill: number;
  paid: number;
  /** still owed after this line */
  owed: number;
  /** everything paid up to and including this line */
  totalPaid: number;
};

const tidy = (text: string | null, fallback: string) => text?.replace(/\s+/g, " ").trim() || fallback;

/** Oldest first. Only the suppliers in `names` are listed, spelled as given there. */
export function vendorBook(names: string[], bills: BookBill[], payments: BookPayment[]): BookLine[] {
  const known = new Map(names.map((n) => [n.trim().toLowerCase(), n]));
  const nameOf = (text: string) => known.get(text.trim().toLowerCase());
  const lines: (Omit<BookLine, "owed" | "totalPaid"> & { order: number })[] = [];
  for (const b of bills) {
    const supplier = nameOf(b.supplier);
    if (!supplier) continue;
    lines.push({ id: `bill-${b.id}`, date: b.date.toISOString().slice(0, 10), supplier, details: tidy(b.description, b.category), account: "", entryNo: null, bill: b.amount, paid: 0, order: 0 });
  }
  for (const p of payments) {
    const supplier = nameOf(p.party);
    if (!supplier) continue;
    lines.push({
      id: p.id, date: p.date.toISOString().slice(0, 10), supplier, details: tidy(p.remark, p.category),
      account: p.mode === "BANK" ? "Bank" : "Petty cash", entryNo: p.entryNo, bill: p.billId ? 0 : p.amountOut, paid: p.amountOut, order: p.entryNo,
    });
  }
  // a bill comes before the payments of the same day
  lines.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  let owed = 0;
  let totalPaid = 0;
  return lines.map(({ order, ...line }) => {
    void order;
    owed += line.bill - line.paid;
    totalPaid += line.paid;
    return { ...line, owed, totalPaid };
  });
}
