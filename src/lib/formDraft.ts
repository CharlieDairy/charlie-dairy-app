// Figures typed on the Daily Record Sheet but not yet saved are kept in this browser, so an error, a refresh or a
// closed tab does not lose them. Each entry remembers what was saved in the box when it was typed: once the box holds
// something else (it was saved, or someone else saved it) the old entry is dropped instead of being put back.

export type Draft = Record<string, { value: string; saved: string }>;

/** The draft after one box changed. A box that is empty, or back to its saved figure, needs no entry. */
export function noteTyped(draft: Draft, name: string, value: string, saved: string): Draft {
  const next = { ...draft };
  if (value.trim() === "" || value === saved) delete next[name];
  else next[name] = { value, saved };
  return next;
}

/**
 * What to put back on a freshly drawn sheet. `savedNow` gives the saved figure in an open box, or null if the box is
 * locked or no longer on the sheet.
 */
export function splitDraft(draft: Draft, savedNow: (name: string) => string | null): { apply: Record<string, string>; keep: Draft } {
  const apply: Record<string, string> = {};
  const keep: Draft = {};
  for (const [name, entry] of Object.entries(draft)) {
    if (savedNow(name) !== entry.saved) continue;
    apply[name] = entry.value;
    keep[name] = entry;
  }
  return { apply, keep };
}

export function loadDraft(key: string): Draft {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "{}");
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(
      Object.entries(parsed as Draft).filter(([, e]) => typeof e?.value === "string" && typeof e?.saved === "string"),
    );
  } catch {
    return {}; // private window or storage switched off: the sheet still works, it just cannot keep a draft
  }
}

export function storeDraft(key: string, draft: Draft): void {
  try {
    if (Object.keys(draft).length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    /* storage full or unavailable */
  }
}
