import { describe, expect, it } from "vitest";
import { badgeTone, modeQuery, readLookup, MODE_KEYS, STATUS_KEYS, SOURCE_KEYS } from "./lookupView";
import { EN } from "./i18n/types";

const base = { requested: "auto", reason: "", sources: [{ id: "rxnorm", name: "x", status: "used" }], medicine: { strengths: [], readAs: null, possibleMatch: null } };

describe("lookup display", () => {
  it("asks the server for an offline check only when the switch is on", () => {
    expect(modeQuery(true)).toBe("/scan?mode=offline");
    expect(modeQuery(false)).toBe("/scan");
  });
  it("ignores anything that does not look like a lookup report", () => {
    expect(readLookup(null)).toBeNull();
    expect(readLookup({ mode: "something-else", sources: [] })).toBeNull();
    expect(readLookup({ ...base, mode: "online", sources: [{ id: 5 }, { id: "ok", status: "used" }] })!.sources).toHaveLength(1);
  });
  it("warns softly when online was wanted but was not fully available", () => {
    expect(badgeTone(readLookup({ ...base, mode: "offline_fallback" })!)).toBe("warning");
    expect(badgeTone(readLookup({ ...base, mode: "offline" })!)).toBe("info");
  });
  it("has wording in the English dictionary for every mode, source and status", () => {
    for (const k of [...Object.values(MODE_KEYS), ...Object.values(SOURCE_KEYS), ...Object.values(STATUS_KEYS)]) expect(EN).toHaveProperty([k]);
  });
  it("never uses claim words in the new wording", () => {
    const text = Object.entries(EN).filter(([k]) => k.startsWith("lookup.")).map(([, v]) => v).join(" ");
    expect(text).not.toMatch(/genuine|authentic|verified|\bsafe\b|original/i);
  });
});
