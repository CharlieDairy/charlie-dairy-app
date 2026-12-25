import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, buildReminders, healthPlan, type AnimalInput, type ReminderInput } from "./build";

const TODAY = "2026-12-25";

const base: ReminderInput = {
  today: TODAY,
  settings: DEFAULT_SETTINGS,
  animals: [],
  done: new Set(),
  inseminationsThisMonth: 0,
  lastOilChange: null,
  vaccines: [],
  deworming: null,
  feed: [],
  milkedYesterday: true,
  pendingApprovals: 0,
};
const animal = (over: Partial<AnimalInput>): AnimalInput => ({ id: "c1", tag: "1", status: "MILKING", code: null, days: null, lastAi: null, expectedCalving: null, dryDate: null, ...over });
const inseminated = (date: string) => animal({ code: "INSEMINATED", lastAi: { id: "a1", date } });
const titles = (over: Partial<ReminderInput>) => buildReminders({ ...base, ...over }).map((r) => r.title);

test("nothing due gives an empty list", () => {
  assert.deepEqual(buildReminders(base), []);
});

test("progesterone shows from two days before day 6 until day 8, and can be ticked off", () => {
  const on = (date: string) => buildReminders({ ...base, animals: [inseminated(date)] });
  assert.deepEqual(on("2026-12-22"), []); // day 3
  assert.equal(on("2026-12-21")[0].urgency, "soon"); // day 4
  assert.equal(on("2026-12-19")[0].urgency, "today"); // day 6
  assert.equal(on("2026-12-19")[0].doneKey, "prog:a1");
  assert.equal(on("2026-12-17")[0].urgency, "today"); // day 8
  assert.deepEqual(on("2026-12-16"), []); // day 9: the window has passed
  assert.deepEqual(titles({ animals: [inseminated("2026-12-19")], done: new Set(["prog:a1"]) }), []);
});

test("watch for return to heat on days 18 to 24", () => {
  assert.deepEqual(titles({ animals: [inseminated("2026-12-07")] }), ["Watch for heat again: tag 1"]);
  assert.deepEqual(titles({ animals: [inseminated("2026-11-30")] }), []);
});

test("animals waiting for heat are one reminder", () => {
  const [r] = buildReminders({ ...base, animals: [animal({ tag: "4", code: "OPEN" }), animal({ tag: "9", code: "WAITING_FOR_HEAT" })] });
  assert.match(r.title, /2 animals/);
  assert.match(r.detail, /Tags 4, 9/);
});

test("pregnancy check, calving and dry-off", () => {
  assert.deepEqual(titles({ animals: [animal({ code: "CHECK_DUE", days: 45 })] }), ["Pregnancy check: tag 1"]);
  assert.equal(buildReminders({ ...base, animals: [animal({ code: "CHECK_OVERDUE", days: 61 })] })[0].urgency, "overdue");
  // the reminder opens that animal ready to record the result
  assert.equal(buildReminders({ ...base, animals: [animal({ code: "CHECK_DUE", days: 45 })] })[0].href, "/entry/animal?cow=c1&event=pd");
  assert.deepEqual(titles({ animals: [animal({ status: "DRY", code: "PREGNANT", expectedCalving: "2027-01-02" })] }), ["Calving soon: tag 1"]);
  assert.deepEqual(titles({ animals: [animal({ code: "PREGNANT", expectedCalving: "2027-02-25" })] }), ["Dry off tag 1"]);
});

test("insemination target shows only when set and not yet met", () => {
  const settings = { ...DEFAULT_SETTINGS, aiTargetPerMonth: 6 };
  assert.deepEqual(titles({ settings, inseminationsThisMonth: 2 }), ["Insemination target: 2 of 6 this month"]);
  assert.deepEqual(titles({ settings, inseminationsThisMonth: 6 }), []);
});

test("a vaccine never recorded is overdue; one due within 30 days is coming up", () => {
  const out = buildReminders({
    ...base,
    vaccines: [
      { name: "FMD", everyDays: 180, lastGiven: null, nextDue: null },
      { name: "HS", everyDays: 365, lastGiven: "2026-01-04", nextDue: null },
      { name: "BQ", everyDays: 365, lastGiven: "2026-04-08", nextDue: "2027-04-08" },
    ],
  });
  assert.deepEqual(out.map((r) => [r.title, r.urgency]), [["No record of FMD", "overdue"], ["HS is due", "soon"]]);
});

test("deworming counts from the last one given", () => {
  const deworming = { everyDays: 90, lastGiven: "2025-10-21" };
  assert.equal(healthPlan({ vaccines: [], deworming })[0].nextDue, "2026-01-19");
  assert.deepEqual(titles({ deworming }), ["Deworming is overdue"]);
});

test("oil change: silent until an interval is set", () => {
  assert.deepEqual(titles({ lastOilChange: "2026-01-01" }), []);
  const settings = { ...DEFAULT_SETTINGS, oilEveryDays: 30 };
  assert.deepEqual(titles({ settings }), ["Milking machine oil"]);
  assert.deepEqual(titles({ settings, lastOilChange: "2026-11-01" }), ["Milking machine oil change is overdue"]);
  assert.deepEqual(titles({ settings, lastOilChange: "2026-12-20" }), []);
});

test("overdue comes first", () => {
  const out = buildReminders({ ...base, milkedYesterday: false, pendingApprovals: 1, feed: [{ title: "Wenda low", detail: "", urgent: false }] });
  assert.deepEqual(out.map((r) => r.urgency), ["overdue", "today", "soon"]);
  assert.equal(out[0].href, "/entry/daily?date=2026-12-24");
});
