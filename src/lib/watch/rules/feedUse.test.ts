import { test } from "node:test";
import assert from "node:assert/strict";
import { findFeedUseGaps } from "./feed";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const TODAY = d("2026-12-09");
const DAY = 86_400_000;

/** One entry a day for each feed, from `from` to `to` inclusive. */
function daily(feeds: string[], from: string, to: string) {
  const rows: { feedType: string; date: Date }[] = [];
  for (let t = d(from).getTime(); t <= d(to).getTime(); t += DAY) for (const f of feeds) rows.push({ feedType: f, date: new Date(t) });
  return rows;
}

test("nothing is flagged while feed is entered every day", () => {
  assert.deepEqual(findFeedUseGaps(daily(["Silage", "Turi"], "2026-10-01", "2026-12-09"), TODAY), []);
  assert.deepEqual(findFeedUseGaps(daily(["Silage", "Turi"], "2026-10-01", "2026-12-08"), TODAY), []); // yesterday is fine
});

test("two days without feed use is a warning, five or more is high priority", () => {
  const two = findFeedUseGaps(daily(["Silage", "Turi"], "2026-10-01", "2026-12-07"), TODAY);
  assert.equal(two.length, 1);
  assert.equal(two[0].severity, "MEDIUM");
  assert.equal(two[0].title, "No feed use recorded for 2 days");
  const five = findFeedUseGaps(daily(["Silage", "Turi"], "2026-10-01", "2026-12-04"), TODAY);
  assert.equal(five[0].severity, "HIGH");
});

test("the real case: last feed use on 3 Nov is a 36 day gap, with no money amounts shown", () => {
  const f = findFeedUseGaps(daily(["Silage", "Wenda", "Turi"], "2026-09-20", "2026-11-03"), TODAY);
  assert.equal(f.length, 1);
  assert.equal(f[0].key, "feed.no-use");
  assert.equal(f[0].title, "No feed use recorded for 36 days");
  assert.equal(f[0].severity, "HIGH");
  assert.equal(f[0].financeOnly, undefined);
  assert.doesNotMatch(f[0].detail + f[0].suggestion, /Rs\s?\d/);
});

test("one regular feed that stopped while the others continue is named", () => {
  const rows = [...daily(["Turi", "Wenda"], "2026-10-01", "2026-12-09"), ...daily(["Silage"], "2026-10-01", "2026-12-01")];
  const f = findFeedUseGaps(rows, TODAY);
  assert.equal(f.length, 1);
  assert.equal(f[0].key, "feed.no-use.silage");
  assert.equal(f[0].title, "Silage use has not been recorded for 8 days");
});

test("a feed used only now and then is not nagged about", () => {
  const rows = [...daily(["Turi"], "2026-10-01", "2026-12-09"), { feedType: "Salt", date: d("2026-10-10") }, { feedType: "Salt", date: d("2026-11-02") }];
  assert.deepEqual(findFeedUseGaps(rows, TODAY), []);
});

test("with no usual recording pattern, or no records at all, nothing is flagged", () => {
  assert.deepEqual(findFeedUseGaps([], TODAY), []);
  assert.deepEqual(findFeedUseGaps(daily(["Silage"], "2026-11-01", "2026-11-05"), TODAY), []); // only 5 entries
});
