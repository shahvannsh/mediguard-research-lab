import { expect, test } from "vitest";
import {
  compareReadAndCode,
  computeHeadlineVerdict,
  formatCodeExpiry,
  formatDurationSeconds,
  formatElapsedSeconds,
  getCheckingStageKey,
  getNotCheckedItems,
  getVerdictPresentation,
  normalizeExpiryMonth,
  safeOfficialUrl,
  sortFindings,
  splitAdviceLines,
} from "./scanView";

test("maps all three verdicts with distinct icon/tone semantics and cautious fallback", () => {
  const warn = getVerdictPresentation("warning_signs");
  expect(warn.tone).toBe("warning");
  expect(warn.helpOpenByDefault).toBe(true);
  expect(warn.titleKey).toBe("verdict.warning_signs");

  const none = getVerdictPresentation("no_warning_signs_found");
  expect(none.tone).toBe("caution");
  expect(none.helpOpenByDefault).toBe(false);
  expect(none.titleKey).toBe("verdict.no_warning_signs_found");

  const couldNot = getVerdictPresentation("could_not_check");
  expect(couldNot.tone).toBe("neutral");
  expect(couldNot.titleKey).toBe("verdict.could_not_check");

  const unknown = getVerdictPresentation("unexpected_value");
  expect(unknown.verdict).toBe("could_not_check");
  expect(unknown.tone).toBe("neutral");
});

test("headline verdict escalates on warning signs or AI escalation and never lowers", () => {
  expect(computeHeadlineVerdict(["no_warning_signs_found", "warning_signs"], false)).toBe("warning_signs");
  expect(computeHeadlineVerdict(["warning_signs", "no_warning_signs_found"], false)).toBe("warning_signs");
  expect(computeHeadlineVerdict(["no_warning_signs_found"], true)).toBe("warning_signs");
  expect(computeHeadlineVerdict(["could_not_check", "could_not_check"], false)).toBe("could_not_check");
  expect(computeHeadlineVerdict(["could_not_check", "no_warning_signs_found"], false)).toBe("no_warning_signs_found");
  expect(computeHeadlineVerdict([], false)).toBe("could_not_check");
});

test("sorts findings with warnings first while keeping relative order", () => {
  const sorted = sortFindings([
    { level: "info", text: "Note 1" },
    { level: "warning", text: "Warn 1" },
    { level: "info", text: "Note 2" },
    { level: "warning", text: "Warn 2" },
  ]);
  expect(sorted.map((f) => f.text)).toEqual(["Warn 1", "Warn 2", "Note 1", "Note 2"]);
});

test("formats elapsed and technical duration seconds", () => {
  expect(formatElapsedSeconds(-100)).toBe("0s");
  expect(formatElapsedSeconds(0)).toBe("0s");
  expect(formatElapsedSeconds(12900)).toBe("12s");
  expect(formatDurationSeconds(undefined)).toBe("0.0 s");
  expect(formatDurationSeconds(4250)).toBe("4.3 s");
});

test("only allows https links to official regulator hosts", () => {
  expect(safeOfficialUrl("https://cdsco.gov.in/opencms/alerts")).toBe("https://cdsco.gov.in/opencms/alerts");
  expect(safeOfficialUrl("https://www.who.int/news/item/1")).toBe("https://www.who.int/news/item/1");
  expect(safeOfficialUrl("https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug")).toBeTruthy();
  expect(safeOfficialUrl("http://cdsco.gov.in/insecure")).toBeNull();
  expect(safeOfficialUrl("https://example.com/fake")).toBeNull();
  expect(safeOfficialUrl("not a url")).toBeNull();
});

test("splits advice into readable sentences without dropping text", () => {
  const advice = "This result cannot prove a medicine is genuine. Ask a pharmacist before use.";
  expect(splitAdviceLines(advice)).toEqual([
    "This result cannot prove a medicine is genuine.",
    "Ask a pharmacist before use.",
  ]);
  expect(splitAdviceLines("")).toEqual([]);
});

test("normalizes expiry dates and formats QR code expiry values", () => {
  expect(normalizeExpiryMonth("240630")).toBe("2024-06");
  expect(normalizeExpiryMonth("06/2024")).toBe("2024-06");
  expect(normalizeExpiryMonth("30/06/2024")).toBe("2024-06");
  expect(normalizeExpiryMonth("12/28")).toBe("2028-12");
  expect(normalizeExpiryMonth("not a date")).toBeNull();
  expect(formatCodeExpiry("240630")).toBe("06/2024");
  expect(formatCodeExpiry("281231")).toBe("12/2028");
  expect(formatCodeExpiry(null)).toBeNull();
});

test("compares printed text against QR/barcode data accurately", () => {
  const mismatch = compareReadAndCode(
    { batch: "DM-2024-19", expiry: "06/2024" },
    { batch: "DM-2024-09", expiry: "240630" },
  );
  expect(mismatch[0]).toEqual({ field: "batch", printed: "DM-2024-19", coded: "DM-2024-09", status: "mismatch" });
  expect(mismatch[1]).toEqual({ field: "expiry", printed: "06/2024", coded: "06/2024", status: "match" });

  const matchNorm = compareReadAndCode(
    { batch: "ab 4521", expiry: "12/2028" },
    { batch: "AB4521", expiry: "281231" },
  );
  expect(matchNorm[0].status).toBe("match");
  expect(matchNorm[1].status).toBe("match");

  const missing = compareReadAndCode({ batch: null, expiry: "09/2027" }, null);
  expect(missing[0].status).toBe("missing");
  expect(missing[1].status).toBe("missing");
});

test("lists what could not be checked and maps elapsed checking stages", () => {
  const incomplete = getNotCheckedItems([{ read: { batch: null, expiry: "09/2027" }, fromCode: null, codes: [] }]);
  expect(incomplete).toContain("notChecked.qr");
  expect(incomplete).toContain("notChecked.batch");
  expect(incomplete).toContain("notChecked.manufacturer");
  expect(incomplete).toContain("notChecked.labTest");
  expect(incomplete).not.toContain("notChecked.expiry");

  expect(getCheckingStageKey(0)).toBe("checking.stage1");
  expect(getCheckingStageKey(5000)).toBe("checking.stage2");
  expect(getCheckingStageKey(13000)).toBe("checking.stage3");
});
