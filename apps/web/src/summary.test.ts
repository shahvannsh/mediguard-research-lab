import { expect, test } from "vitest";
import { EN, type MessageKey } from "./i18n/types";
import { buildSummary, type SummaryScan } from "./summary";

const t = (k: MessageKey) => EN[k];
const scan: SummaryScan = {
  read: { batch: "AB123", expiry: null },
  fromCode: { batch: "AB999", expiry: null },
  reading: { confidence: { batch: 0.92, expiry: 0 } },
  result: { findings: [{ level: "info", text: "A note." }, { level: "warning", text: "A warning." }], advice: "Ask a pharmacist." },
};

test("says what was read, compared and not checked, with warnings first", () => {
  const s = buildSummary([scan], "Warning signs found", null, t);
  expect(s).toContain("Batch number: AB123 (reading score 92/100)");
  expect(s).toContain("Expiry date: not found");
  expect(s).toContain("AB999: Differs");
  expect(s).toContain("Printed expiry date");
  expect(s.indexOf("A warning.")).toBeLessThan(s.indexOf("A note."));
  expect(s.endsWith(EN["summary.note"])).toBe(true);
});

test("does not claim an alert search without a batch", () => {
  const s = buildSummary([{ ...scan, read: { batch: null, expiry: null } }], "x", null, t);
  expect(s).toContain(EN["summary.alertsNotSearched"]);
});

test("adds AI concern and keeps urgent wording near the top", () => {
  const s = buildSummary([scan], "x", { escalate: true, urgent_medical: true, advice: ["Get help now."], issues: [] }, t);
  expect(s.split("\n")[1]).toBe("Get help now.");
  expect(s).toContain(EN["summary.aiConcern"]);
});

test("the new wording never calls a medicine genuine or safe", () => {
  const own = Object.entries(EN).filter(([k]) => k.startsWith("summary.") && k !== "summary.note").map(([, v]) => v).join(" ");
  expect(own).not.toMatch(/genuine|authentic|original|verified|safe/i);
});
