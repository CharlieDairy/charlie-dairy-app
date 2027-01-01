import { redirect } from "next/navigation";

// The old cash form is gone: money is entered in the Cash Book.
export default function CashEntryPage() {
  redirect("/admin/reports/cash-register?mode=ALL");
}
