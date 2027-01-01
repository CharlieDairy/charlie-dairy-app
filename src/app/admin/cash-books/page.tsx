import { redirect } from "next/navigation";

// The cash books are now inside the Cash Book.
export default function OldCashBooksPage() {
  redirect("/admin/reports/cash-register");
}
