import { redirect } from "next/navigation";

// Recorded on Animal Event: pick the tag, then what happened. This address only forwards old links there.
export default function PregnancyCheckEntryPage() {
  redirect("/entry/animal");
}
