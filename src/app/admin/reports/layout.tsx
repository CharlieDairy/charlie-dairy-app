import { Suspense } from "react";
import ReportTabs from "@/components/ReportTabs";
import { getLiveUser } from "@/lib/access";
import { accessKey } from "@/lib/modules";
import { reportGroups } from "@/lib/nav";

export default async function ReportsLayout({ children }: { children: React.ReactNode }) {
  // the admin layout above has already checked who may open this page; this only picks which tabs to offer
  const user = await getLiveUser();
  if (!user) return children;
  return (
    <>
      <Suspense fallback={null}>
        <ReportTabs groups={reportGroups(accessKey(user.role, user.fullAccess))} />
      </Suspense>
      {children}
    </>
  );
}
