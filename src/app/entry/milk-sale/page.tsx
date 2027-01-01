import { redirect } from "next/navigation";

// Milk sold and used is entered on the Day Sheet. This address only forwards old links there.
export default function MilkSaleEntryPage() {
  redirect("/entry/daily");
}
