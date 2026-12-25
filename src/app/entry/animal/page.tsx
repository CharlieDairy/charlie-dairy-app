import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getLiveUser, hasPermission } from "@/lib/access";
import { animalEventHref, eventsFor, type AnimalEventKey } from "@/lib/animalEvents";
import { getBreedingTagMap } from "@/lib/breeding/herdState";
import { getLabelMap, labelFor } from "@/lib/masterData";
import BreedingBadge from "@/components/BreedingBadge";
import HeatForm from "../breeding/heat/HeatForm";
import InseminationForm from "../breeding/ai/InseminationForm";
import PregnancyCheckForm from "../breeding/pregnancy-check/PregnancyCheckForm";
import CalvingForm from "../breeding/calving/CalvingForm";
import TreatmentForm from "../health/treatment/TreatmentForm";
import VaccinationForm from "../health/vaccination/VaccinationForm";
import WeightEntryForm from "../weight/WeightEntryForm";
import ExitForm from "./ExitForm";

export default async function AnimalEventPage({ searchParams }: { searchParams: Promise<{ cow?: string; tag?: string; event?: string }> }) {
  const user = await getLiveUser();
  if (!user) redirect("/login");
  const { cow: cowId, tag: typed, event: eventKey } = await searchParams;

  const select = { id: true, tag: true, gender: true, status: true } as const;
  const cow = cowId
    ? await prisma.cow.findUnique({ where: { id: cowId }, select })
    : typed?.trim()
      ? await prisma.cow.findFirst({ where: { tag: { equals: typed.trim(), mode: "insensitive" } }, select })
      : null;
  const [statusLabels, breeding] = await Promise.all([getLabelMap("COW_STATUS"), getBreedingTagMap()]);

  if (!cow) {
    const herd = (
      await prisma.cow.findMany({ where: { status: { notIn: ["SOLD", "DEAD"] } }, select: { id: true, tag: true, status: true } })
    ).sort((a, b) => Number(a.tag) - Number(b.tag) || a.tag.localeCompare(b.tag));
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold text-neutral-900">Animal Event</h1>
        <p className="text-sm text-neutral-500">Pick the animal, then what happened.</p>
        <form action="/entry/animal" className="flex gap-2">
          <input
            name="tag"
            required
            inputMode="numeric"
            aria-label="Tag number"
            placeholder="Type the tag number"
            className="min-w-0 flex-1 border border-neutral-300 rounded-md px-3 py-2 text-base bg-white"
          />
          <button type="submit" className="rounded-md bg-green-700 px-4 py-2 font-medium text-white">
            Open
          </button>
        </form>
        {(typed || cowId) && (
          <p className="text-sm text-red-600" role="status">
            No animal with {typed ? `tag ${typed}` : "that link"}. Pick one below.
          </p>
        )}
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
          {herd.map((c) => (
            <li key={c.id}>
              <Link
                href={animalEventHref(c.id)}
                className="flex h-full flex-col items-center rounded-lg border border-neutral-200 bg-white px-1 py-2 text-center hover:border-green-700"
              >
                <span className="text-lg font-semibold text-neutral-900">{c.tag}</span>
                <span className="text-xs text-neutral-500">{breeding.get(c.id)?.label ?? labelFor(statusLabels, c.status)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const gone = cow.status === "SOLD" || cow.status === "DEAD";
  const events = gone ? [] : eventsFor(cow.gender, (e) => hasPermission(user, e.module, e.action));
  const chosen = events.find((e) => e.key === eventKey);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-neutral-900">Tag {cow.tag}</h1>
        <Link href="/entry/animal" className="link-btn">
          Another animal
        </Link>
      </div>

      <div className="flex flex-col items-start gap-1 rounded-lg border border-neutral-200 bg-white p-4">
        <span className="text-sm text-neutral-600">{labelFor(statusLabels, cow.status)}</span>
        <BreedingBadge tag={breeding.get(cow.id)} withDetail />
        <Link href={`/admin/cows/${cow.id}`} className="text-sm font-semibold text-green-800 underline">
          Profile and history
        </Link>
      </div>

      {gone ? (
        <p className="text-sm text-neutral-600">This animal is no longer on the farm, so there is nothing to record.</p>
      ) : (
        <nav aria-label="What happened" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {events.map((e) => (
            <Link
              key={e.key}
              href={animalEventHref(cow.id, e.key)}
              aria-current={e.key === chosen?.key ? "true" : undefined}
              className={`rounded-lg border px-3 py-3 text-center font-medium ${
                e.key === chosen?.key ? "border-green-700 bg-green-700 text-white" : "border-neutral-200 bg-white text-neutral-800 hover:border-green-700"
              }`}
            >
              {e.label}
            </Link>
          ))}
        </nav>
      )}

      {chosen && (
        // keyed so a half-typed form never carries over to another animal or event
        <section key={`${cow.id}-${chosen.key}`} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-700">
            {chosen.label} · tag {cow.tag}
          </h2>
          <EventForm event={chosen.key} cow={{ id: cow.id, tag: cow.tag }} />
        </section>
      )}
    </div>
  );
}

/** The same form, and so the same saving rules, as the screen each event used to have -- with the animal chosen. */
async function EventForm({ event, cow }: { event: AnimalEventKey; cow: { id: string; tag: string } }) {
  const one = { cows: [cow], cowId: cow.id };
  switch (event) {
    case "heat":
      return <HeatForm {...one} />;
    case "ai":
      return <InseminationForm {...one} />;
    case "pd":
      return <PregnancyCheckForm {...one} />;
    case "calving":
      return <CalvingForm {...one} />;
    case "treatment": {
      const medicines = await prisma.medicineDef.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { name: true } });
      return <TreatmentForm {...one} medicineNames={medicines.map((m) => m.name)} />;
    }
    case "vaccine": {
      const vaccines = await prisma.vaccineDef.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { name: true } });
      return <VaccinationForm {...one} vaccineNames={vaccines.map((v) => v.name)} />;
    }
    case "weight":
      return <WeightEntryForm {...one} />;
    case "exit":
      return <ExitForm cowId={cow.id} tag={cow.tag} />;
  }
}
