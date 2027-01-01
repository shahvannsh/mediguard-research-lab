import type { BannerTone } from "./components/Banner";
import type { MessageKey } from "./i18n/types";

export type Finding = { level: string; text: string };
export type Verdict = "warning_signs" | "no_warning_signs_found" | "could_not_check";

export type VerdictPresentation = {
  verdict: Verdict;
  tone: BannerTone;
  titleKey: MessageKey;
  helpOpenByDefault: boolean;
  /** Higher number means more urgent; used when combining multiple photos. */
  severity: number;
};

const PRESENTATIONS: Record<Verdict, VerdictPresentation> = {
  warning_signs: {
    verdict: "warning_signs",
    tone: "warning",
    titleKey: "verdict.warning_signs",
    helpOpenByDefault: true,
    severity: 3,
  },
  could_not_check: {
    verdict: "could_not_check",
    tone: "neutral",
    titleKey: "verdict.could_not_check",
    helpOpenByDefault: false,
    severity: 2,
  },
  no_warning_signs_found: {
    verdict: "no_warning_signs_found",
    tone: "caution",
    titleKey: "verdict.no_warning_signs_found",
    helpOpenByDefault: false,
    severity: 1,
  },
};

/** Maps a verdict string to visual presentation. Unknown verdicts fall back cautiously to could_not_check. */
export function getVerdictPresentation(verdict: string | undefined): VerdictPresentation {
  if (verdict === "warning_signs" || verdict === "no_warning_signs_found" || verdict === "could_not_check") {
    return PRESENTATIONS[verdict];
  }
  return PRESENTATIONS.could_not_check;
}

/** Combines multiple photo verdicts and AI escalation. Escalation or warnings can never be lowered. */
export function computeHeadlineVerdict(verdicts: string[], helpEscalate = false): Verdict {
  if (helpEscalate || verdicts.includes("warning_signs")) return "warning_signs";
  if (verdicts.length === 0) return "could_not_check";
  if (verdicts.every((v) => v === "could_not_check")) return "could_not_check";
  const last = verdicts[verdicts.length - 1];
  return getVerdictPresentation(last).verdict;
}

/** Puts warnings first while preserving original order within each level. */
export function sortFindings(findings: Finding[]): Finding[] {
  const warnings: Finding[] = [];
  const other: Finding[] = [];
  for (const f of findings) {
    if (f.level === "warning") warnings.push(f);
    else other.push(f);
  }
  return [...warnings, ...other];
}

export function formatElapsedSeconds(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${s}s`;
}

export function formatDurationSeconds(ms: number | undefined): string {
  return `${((ms ?? 0) / 1000).toFixed(1)} s`;
}

/** Only real https links to official regulator hosts are shown as clickable links. */
export function safeOfficialUrl(u: string): string | null {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && /(^|\.)(cdsco\.gov\.in|cdscoonline\.gov\.in|who\.int|cdsco\.mohfw\.gov\.in)$/.test(x.hostname)
      ? x.href
      : null;
  } catch {
    return null;
  }
}

/** Splits advice text into short readable sentences without altering a single word. */
export function splitAdviceLines(advice: string): string[] {
  const trimmed = advice.trim();
  if (!trimmed) return [];
  const parts = trimmed.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g);
  return parts ? parts.map((p) => p.trim()).filter(Boolean) : [trimmed];
}

export type CompareStatus = "match" | "mismatch" | "missing";

export type FieldComparison = {
  field: "batch" | "expiry";
  printed: string | null;
  coded: string | null;
  status: CompareStatus;
};

function normBatch(value: string | null | undefined): string {
  return (value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Normalizes YYMMDD (from code) or MM/YYYY / DD/MM/YYYY (from pack) to YYYY-MM when possible for comparison. */
export function normalizeExpiryMonth(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  // GS1 YYMMDD (e.g. 240630 -> 2024-06)
  if (/^\d{6}$/.test(s)) {
    const yy = Number(s.slice(0, 2));
    const mm = Number(s.slice(2, 4));
    if (mm >= 1 && mm <= 12) return `${2000 + yy}-${String(mm).padStart(2, "0")}`;
  }
  // MM/YYYY or MM-YYYY or MM.YYYY
  const my = /^(0?[1-9]|1[0-2])\s*[/.-]\s*(\d{4})$/.exec(s);
  if (my) return `${my[2]}-${my[1].padStart(2, "0")}`;
  // DD/MM/YYYY
  const dmy = /^\d{1,2}\s*[/.-]\s*(0?[1-9]|1[0-2])\s*[/.-]\s*(\d{4})$/.exec(s);
  if (dmy) return `${dmy[2]}-${dmy[1].padStart(2, "0")}`;
  // MM/YY
  const my2 = /^(0?[1-9]|1[0-2])\s*[/.-]\s*(\d{2})$/.exec(s);
  if (my2) return `20${my2[2]}-${my2[1].padStart(2, "0")}`;
  // YYYY-MM
  const ym = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(s);
  if (ym) return `${ym[1]}-${ym[2]}`;
  return null;
}

/** Formats YYMMDD expiry from a code for display (e.g. 240630 -> 06/2024). */
export function formatCodeExpiry(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = normalizeExpiryMonth(raw);
  if (m) {
    const [yyyy, mm] = m.split("-");
    return `${mm}/${yyyy}`;
  }
  return raw;
}

/** Builds side-by-side comparison rows between printed text and QR/barcode data. */
export function compareReadAndCode(
  read: { batch: string | null; expiry: string | null },
  fromCode: { gtin?: string | null; batch: string | null; expiry: string | null } | null | undefined,
): FieldComparison[] {
  const printedBatch = read.batch?.trim() || null;
  const codedBatch = fromCode?.batch?.trim() || null;
  let batchStatus: CompareStatus = "missing";
  if (printedBatch && codedBatch) {
    batchStatus = normBatch(printedBatch) === normBatch(codedBatch) ? "match" : "mismatch";
  }

  const printedExpiry = read.expiry?.trim() || null;
  const codedExpiryRaw = fromCode?.expiry?.trim() || null;
  const codedExpiry = formatCodeExpiry(codedExpiryRaw);
  let expiryStatus: CompareStatus = "missing";
  if (printedExpiry && codedExpiryRaw) {
    const pm = normalizeExpiryMonth(printedExpiry);
    const cm = normalizeExpiryMonth(codedExpiryRaw);
    if (pm && cm) expiryStatus = pm === cm ? "match" : "mismatch";
    else expiryStatus = printedExpiry.toUpperCase() === codedExpiryRaw.toUpperCase() ? "match" : "mismatch";
  }

  return [
    { field: "batch", printed: printedBatch, coded: codedBatch, status: batchStatus },
    { field: "expiry", printed: printedExpiry, coded: codedExpiry, status: expiryStatus },
  ];
}

/** Lists concrete items that could not be checked from photos alone. */
export function getNotCheckedItems(
  scans: { read: { batch: string | null; expiry: string | null }; fromCode?: { batch: string | null; expiry: string | null } | null; codes: string[] }[],
): MessageKey[] {
  const items: MessageKey[] = ["notChecked.manufacturer", "notChecked.labTest"];
  if (scans.length > 0) {
    const anyCode = scans.some((s) => Boolean(s.fromCode));
    const anyBatch = scans.some((s) => Boolean(s.read.batch || s.fromCode?.batch));
    const anyExpiry = scans.some((s) => Boolean(s.read.expiry || s.fromCode?.expiry));
    if (!anyCode) items.unshift("notChecked.qr");
    if (!anyBatch) items.unshift("notChecked.batch");
    if (!anyExpiry) items.unshift("notChecked.expiry");
  }
  return items;
}

/** Calm stage label key based on elapsed checking time (no fake percentages). */
export function getCheckingStageKey(elapsedMs: number): MessageKey {
  if (elapsedMs < 4000) return "checking.stage1";
  if (elapsedMs < 12000) return "checking.stage2";
  return "checking.stage3";
}
