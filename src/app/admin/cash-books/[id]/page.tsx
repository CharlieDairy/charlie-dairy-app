import { redirect } from "next/navigation";

// The cash books are now inside the Cash Book.
export default function OldCashBookPage() {
  redirect("/admin/reports/cash-register");
}
