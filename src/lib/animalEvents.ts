// What can happen to one animal, as the Animal Event screen offers it (/entry/animal): pick the tag, then the event.

export type AnimalEventKey = "heat" | "ai" | "pd" | "calving" | "treatment" | "vaccine" | "weight" | "exit";

export type AnimalEvent = {
  key: AnimalEventKey;
  label: string;
  /** permission the save needs */
  module: "breeding" | "health" | "weight" | "herd";
  action: "CREATE" | "EDIT";
  femaleOnly?: boolean;
};

export const ANIMAL_EVENTS: AnimalEvent[] = [
  { key: "heat", label: "Heat seen", module: "breeding", action: "CREATE", femaleOnly: true },
  { key: "ai", label: "A.I. / service", module: "breeding", action: "CREATE", femaleOnly: true },
  { key: "pd", label: "Pregnancy check", module: "breeding", action: "CREATE", femaleOnly: true },
  { key: "calving", label: "Calved", module: "breeding", action: "CREATE", femaleOnly: true },
  { key: "treatment", label: "Treatment", module: "health", action: "CREATE" },
  { key: "vaccine", label: "Vaccine", module: "health", action: "CREATE" },
  { key: "weight", label: "Weight", module: "weight", action: "CREATE" },
  { key: "exit", label: "Sold or died", module: "herd", action: "EDIT" },
];

/** The events offered for an animal: breeding ones only for females, and only what the user may save. */
export function eventsFor(gender: string, allowed: (event: AnimalEvent) => boolean): AnimalEvent[] {
  return ANIMAL_EVENTS.filter((e) => (!e.femaleOnly || gender === "FEMALE") && allowed(e));
}

export function animalEventHref(cowId: string, event?: AnimalEventKey): string {
  return `/entry/animal?cow=${encodeURIComponent(cowId)}${event ? `&event=${event}` : ""}`;
}
