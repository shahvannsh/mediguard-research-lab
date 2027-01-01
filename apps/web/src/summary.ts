/** The plain-text record of a check, for showing a pharmacist. No photo and no raw photo text go into it. */
import type { MessageKey } from "./i18n/types";
import { readLookup, MODE_KEYS, SOURCE_KEYS, STATUS_KEYS } from "./lookupView";
import { compareReadAndCode, sortFindings, type Finding } from "./scanView";

export type SummaryScan = {
  checkedAt?: string;
  read: { batch: string | null; expiry: string | null };
  fromCode?: { batch: string | null; expiry: string | null } | null;
  result: { findings: Finding[]; advice: string };
  reading?: { confidence?: { batch?: number; expiry?: number } } | null;
  lookup?: unknown;
};
export type SummaryAi = { escalate: boolean; urgent_medical: boolean; advice: string[]; issues: { text: string }[]; ai?: boolean } | null;
type T = (key: MessageKey) => string;

export function buildSummary(scans: SummaryScan[], verdict: string, ai: SummaryAi, t: T): string {
  const out = [`${t("summary.heading")}: ${verdict}`];
  if (ai?.urgent_medical && ai.advice[0]) out.push(ai.advice[0]);

  scans.forEach((s, i) => {
    const lookup = readLookup(s.lookup);
    const sure = (field: "batch" | "expiry") => {
      const value = s.read[field];
      if (!value) return t("result.notFound");
      const score = s.reading?.confidence?.[field];
      return score ? `${value} (${t("summary.score")} ${Math.round(score * 100)}/100)` : value;
    };
    out.push("", `${t("summary.photo")} ${i + 1}${s.checkedAt ? ` (${s.checkedAt})` : ""}`);

    out.push("", t("summary.read"));
    if (lookup?.medicine?.readAs) out.push(`- ${t("summary.name")}: ${lookup.medicine.readAs}`);
    out.push(`- ${t("compare.batch")}: ${sure("batch")}`, `- ${t("compare.expiry")}: ${sure("expiry")}`, `- ${t("summary.scoreNote")}`);

    out.push("", t("summary.compared"));
    for (const row of compareReadAndCode(s.read, s.fromCode)) {
      const label = t(row.field === "batch" ? "compare.batch" : "compare.expiry");
      const status = row.status === "match" ? "compare.match" : row.status === "mismatch" ? "compare.mismatch" : "summary.notCompared";
      out.push(`- ${label}: ${t("compare.colPrinted")} ${row.printed ?? t("result.notFound")}; ${t("compare.colCode")} ${row.coded ?? t("result.notFound")}: ${t(status)}`);
    }
    const emptyList = lookup?.sources.some((x) => x.id === "local_alerts" && x.status === "empty");
    out.push(`- ${t(s.read.batch && !emptyList ? "summary.alertsSearched" : "summary.alertsNotSearched")}`);

    out.push("", t("result.findingsTitle"));
    for (const f of sortFindings(s.result.findings)) out.push(`- ${f.level === "warning" ? t("result.warningPrefix") : ""}${f.text}`);

    if (lookup) {
      out.push("", t("lookup.sourcesTitle"), `- ${t(MODE_KEYS[lookup.mode])}`);
      for (const x of lookup.sources) {
        const name = SOURCE_KEYS[x.id] ? t(SOURCE_KEYS[x.id] as MessageKey) : x.name;
        const status = STATUS_KEYS[x.status] ? t(STATUS_KEYS[x.status] as MessageKey) : x.status;
        out.push(`- ${name}: ${status}${x.asOf ? ` (${t("lookup.asOf").replace("{month}", x.asOf)})` : ""}`);
      }
    }
  });

  // What no photo can check, judged across all the photos together
  const has = (field: "batch" | "expiry") => scans.some((s) => s.read[field] || s.fromCode?.[field]);
  const missing: MessageKey[] = ["notChecked.manufacturer", "notChecked.labTest"];
  if (!has("batch")) missing.push("notChecked.batch");
  if (!has("expiry")) missing.push("notChecked.expiry");
  if (!scans.some((s) => s.fromCode)) missing.push("notChecked.qr");
  out.push("", t("notChecked.title"), ...missing.map((k) => `- ${t(k)}`));

  if (ai && ai.ai !== false && (ai.escalate || ai.issues.length)) {
    out.push("", t("summary.aiTitle"), ...(ai.escalate ? [`- ${t("summary.aiConcern")}`] : []), ...ai.issues.map((x) => `- ${x.text}`));
  }
  const last = scans[scans.length - 1];
  if (last) out.push("", t("result.whatToDoTitle"), last.result.advice);
  out.push("", t("summary.note"));
  return out.join("\n");
}
