import Link from "next/link";
import { getLiveUser } from "@/lib/access";
import { hiddenScreens } from "@/lib/nav";

// Screens left out of the menu because they are not in use. Nothing was removed: each still opens from here.
export default async function HiddenScreensPage() {
  const user = await getLiveUser();
  if (!user) return null; // the layout already renders AccountBlocked in this case
  const screens = hiddenScreens(user.role);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold text-neutral-900">Hidden Screens</h1>
      <p className="text-sm text-neutral-500">
        These are kept out of the menu because they are not in use, or a newer screen does the same job. Their records are still here.
      </p>
      {screens.length === 0 ? (
        <p className="text-sm text-neutral-400">There are none for your account.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {screens.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="block rounded-lg border border-neutral-200 bg-white p-4 font-medium text-neutral-900 shadow-sm">
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
