import test from "node:test";
import assert from "node:assert/strict";
import { animalEventHref, eventsFor } from "./animalEvents";

const all = () => true;

test("Breeding events are offered for females only", () => {
  const male = eventsFor("MALE", all).map((e) => e.key);
  assert.deepEqual(male, ["treatment", "vaccine", "weight", "exit"]);
  assert.deepEqual(eventsFor("FEMALE", all).map((e) => e.key), ["heat", "ai", "pd", "calving", ...male]);
});

test("Only the events the user may save are offered", () => {
  assert.deepEqual(eventsFor("FEMALE", (e) => e.module === "weight").map((e) => e.key), ["weight"]);
  assert.deepEqual(eventsFor("FEMALE", () => false), []);
});

test("A link can open the animal, or one event on it", () => {
  assert.equal(animalEventHref("abc"), "/entry/animal?cow=abc");
  assert.equal(animalEventHref("abc", "pd"), "/entry/animal?cow=abc&event=pd");
});
