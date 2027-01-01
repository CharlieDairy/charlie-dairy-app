import { redirect } from "next/navigation";

// Feed received and used is entered on the Day Sheet. This address only forwards old links there.
export default function FeedEntryPage() {
  redirect("/entry/daily");
}
