import { redirect } from "next/navigation";

// One person's absence is marked on Attendance. This address only forwards old links there.
export default function MarkAbsencePage() {
  redirect("/entry/team/attendance");
}
