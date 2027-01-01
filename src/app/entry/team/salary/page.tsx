import { redirect } from "next/navigation";

// Salary is paid with Cash Out in the Cash Book.
export default function SalaryPaymentEntryPage() {
  redirect("/admin/reports/cash-register?add=out&for=salary");
}
