/**
 * Dev-only mock fixtures. Guarded by import.meta.env.DEV && import.meta.env.VITE_MOCK === "1".
 * Marker checked by scripts/check-no-mock.mjs after production builds:
 */
export const MOCK_MARKER = "__MEDIGUARD_MOCK__";

export type MockScanScenario =
  | "warning_signs"
  | "no_warning_signs_found"
  | "could_not_check"
  | "slow"
  | "busy"
  | "unreadable"
  | "failed";

export type MockAssistScenario = "answer" | "urgent" | "rejected" | "busy";
export type MockDataScenario = "loaded" | "empty";

const ADVICE =
  "This result cannot prove a medicine is genuine. If anything looks wrong, or you are unsure, ask a pharmacist before use and report suspected fakes to your state drug control office or CDSCO.";

export const MOCK_SCANS: Record<"warning_signs" | "no_warning_signs_found" | "could_not_check", unknown> = {
  warning_signs: {
    imageSize: 184320,
    fromCode: { gtin: "08901234567890", batch: "DM-2024-09", expiry: "240630" },
    codes: ["(01)08901234567890(17)240630(10)DM-2024-09"],
    read: { batch: "DM-2024-19", expiry: "06/2024" },
    ocrText: "DEMO-MOL 500mg Tablets\nB.No: DM-2024-19\nMFG: 07/2022\nEXP: 06/2024\nFictional sample pack for testing",
    result: {
      verdict: "warning_signs",
      findings: [
        { level: "info", text: "The code's contents were not confirmed with the manufacturer or a regulator." },
        {
          level: "warning",
          text: "The batch number in the code does not match the batch read from the pack. Photo text can be misread, so compare them by eye.",
        },
        { level: "warning", text: "The medicine is past its expiry date. Do not use it." },
        {
          level: "warning",
          text: "Batch DM-2024-09 matches a DEMO alert entry for failed lab quality tests. Always confirm on the official source.",
        },
      ],
      advice: ADVICE,
    },
    readMs: 3420,
  },
  no_warning_signs_found: {
    imageSize: 192410,
    fromCode: { gtin: "08901234567890", batch: "AB4521", expiry: "281231" },
    codes: ["(01)08901234567890(17)281231(10)AB4521"],
    read: { batch: "AB4521", expiry: "12/2028" },
    ocrText: "EXEMPLA-TAB 250\nB.No: AB4521\nMFG: 01/2026\nEXP: 12/2028\nFictional sample pack",
    result: {
      verdict: "no_warning_signs_found",
      findings: [
        { level: "info", text: "The batch number in the code (AB4521) also appears in the printed text." },
        { level: "info", text: "The expiry month in the code (12/2028) also appears in the printed text." },
        { level: "info", text: "The code's contents were not confirmed with the manufacturer or a regulator." },
      ],
      advice: ADVICE,
    },
    readMs: 2810,
  },
  could_not_check: {
    imageSize: 98120,
    fromCode: null,
    codes: [],
    read: { batch: null, expiry: "09/2027" },
    ocrText: "...500mg\nEXP 09/2027",
    result: {
      verdict: "could_not_check",
      findings: [
        { level: "info", text: "No QR or barcode was provided. Only some brands are required to carry one, so this alone is not a warning sign." },
        { level: "info", text: "No batch number was read." },
      ],
      advice: ADVICE,
    },
    readMs: 2140,
  },
};

export const MOCK_ASSIST: Record<"answer" | "urgent" | "rejected", unknown> = {
  answer: {
    meaning: [
      "The expiry date read from the pack has already passed.",
      "The batch number in the QR code differs from the printed text.",
      "This software cannot confirm the medicine with the maker.",
    ],
    issues: [
      { category: "expiry", text: "The pack appears past its expiry date of 06/2024." },
      { category: "batch_or_code_mismatch", text: "Printed batch DM-2024-19 does not match code batch DM-2024-09." },
      { category: "alert_list_match", text: "Code batch matches a sample alert entry for failed lab quality tests." },
    ],
    advice: [
      "Do not take this medicine until a pharmacist checks the pack.",
      "Compare the printed batch number and expiry date by eye.",
      "Keep the pack and photos if you report it to CDSCO.",
    ],
    questions: [
      "Does the batch number on the box match the strip?",
      "Was the foil seal intact when you bought it?",
    ],
    escalate: true,
    urgent_medical: false,
    ai: true,
    answeredBy: "ollama",
  },
  urgent: {
    meaning: [
      "Someone may have taken a medicine that showed warning signs.",
      "Software cannot check what is inside the tablet or capsule.",
    ],
    issues: [
      { category: "expiry", text: "The pack appears past its expiry date." },
      { category: "possible_counterfeit_signs", text: "The code and printed text do not match." },
    ],
    advice: [
      "If anyone has already taken this medicine and feels unwell, get medical help now (in India, call 112 or go to the nearest hospital) and take the pack with you.",
      "Do not give any more doses from this pack.",
      "Ask a pharmacist or doctor to inspect the pack.",
    ],
    questions: [],
    escalate: true,
    urgent_medical: true,
    ai: true, answeredBy: "claude",
  },
  rejected: {
    meaning: [],
    issues: [],
    advice: [
      "The AI explanation is not available. Follow the advice shown with the result, and ask a pharmacist before using this medicine.",
    ],
    questions: [],
    escalate: false,
    urgent_medical: false,
    ai: false,
  },
};

export const MOCK_ALERT_ROWS = [
  {
    product: "DEMO-MOL 500mg Tablets (fictional)",
    batch: "DM-2024-09",
    manufacturer: "Example Pharma Pvt. Ltd.",
    kind: "nsq",
    month: "2026-06",
    authority: "DEMO",
    source: "https://cdsco.gov.in/opencms/opencms/en/Notifications/Alerts/",
  },
  {
    product: "SAMPLE-AMOX 250mg Capsules (fictional)",
    batch: "SA-88412",
    manufacturer: "Sample Remedies",
    kind: "spurious",
    month: "2026-05",
    authority: "CDSCO",
    source: "https://cdsco.gov.in/opencms/opencms/en/Notifications/Alerts/",
  },
  {
    product: "TEST-SYRUP 60ml (fictional)",
    batch: "TS-1904B",
    manufacturer: "Fictional Labs",
    kind: "nsq",
    month: "2026-05",
    authority: "WHO",
    source: "https://www.who.int/news/item/31-08-2021-medical-product-alert-n-5-2021-falsified-covishield-vaccine",
  },
  {
    product: "EXEMPLA-VIT D3 (fictional)",
    batch: "EV-7721",
    manufacturer: "Test Bio Ltd.",
    kind: "nsq",
    month: "2026-04",
    authority: "CDSCO",
    source: "https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug",
  },
];

export const MOCK_DATA_SUMMARY_LOADED = {
  records: 1428,
  earliestMonth: "2024-01",
  latestMonth: "2026-06",
  byAuthority: { CDSCO: 1290, WHO: 137, DEMO: 1 },
  byKind: { nsq: 1214, spurious: 214 },
  months: [
    { month: "2026-06", count: 64 },
    { month: "2026-05", count: 78 },
    { month: "2026-04", count: 55 },
  ],
  loadedAt: "2026-06-20",
};

export const MOCK_DATA_SUMMARY_EMPTY = {
  records: 0,
  earliestMonth: null,
  latestMonth: null,
  byAuthority: {},
  byKind: {},
  months: [],
  loadedAt: null,
};

/** What the checker reports about how a scan was done (fictional values, shaped like the real report). */
export function mockLookup(mode: string | null, fallback = false) {
  const local = { id: "local_alerts", name: "Alert lists saved on this server", status: "used", entries: 4974, asOf: "2026-10" };
  if (mode === "offline") return { requested: "offline", mode: "offline", reason: "You chose an offline check.", sources: [local,
    { id: "cdsco_live", name: "CDSCO live alert lists", status: "skipped" }, { id: "rxnorm", name: "Drug-name lookup", status: "skipped" }],
    medicine: { strengths: ["500 mg"], readAs: "SAMPLE 500 mg", possibleMatch: null } };
  if (fallback) return { requested: "auto", mode: "offline_fallback", reason: "", sources: [local,
    { id: "cdsco_live", name: "CDSCO live alert lists", status: "unavailable" }, { id: "rxnorm", name: "Drug-name lookup", status: "unavailable" }],
    medicine: { strengths: ["500 mg"], readAs: "SAMPLE 500 mg", possibleMatch: null } };
  return { requested: "auto", mode: "online", reason: "", sources: [local,
    { id: "cdsco_live", name: "CDSCO live alert lists", status: "used", entries: 212, asOf: "2026-12" },
    { id: "rxnorm", name: "Drug-name lookup", status: "used" }],
    medicine: { strengths: ["500 mg"], readAs: "SAMPLE 500 mg", possibleMatch: { name: "Sample medicine 500 MG Oral Tablet", rxcui: "0", score: 92, matchedText: "SAMPLE 500 mg" } } };
}
