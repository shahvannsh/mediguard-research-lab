/** What a scan says about how it was checked: online or offline, and which sources answered. */
export type LookupSource = { id: string; name: string; status: string; asOf?: string | null; entries?: number; refreshedAt?: number | null };
export type Lookup = {
  requested: "auto" | "offline"; mode: "online" | "online_partial" | "offline" | "offline_fallback"; reason: string;
  sources: LookupSource[];
  medicine: { strengths: string[]; readAs: string | null; possibleMatch: { name: string; rxcui: string; score: number; matchedText: string } | null };
};

export const MODE_KEYS = {
  online: "lookup.badge.online", online_partial: "lookup.badge.online_partial",
  offline: "lookup.badge.offline", offline_fallback: "lookup.badge.offline_fallback",
} as const;
export const SOURCE_KEYS: Record<string, string> = { local_alerts: "lookup.source.local_alerts", cdsco_live: "lookup.source.cdsco_live", rxnorm: "lookup.source.rxnorm" };
export const STATUS_KEYS: Record<string, string> = {
  used: "lookup.status.used", no_match: "lookup.status.no_match", unavailable: "lookup.status.unavailable",
  skipped: "lookup.status.skipped", empty: "lookup.status.empty", not_needed: "lookup.status.not_needed", stale: "lookup.status.stale",
};

/** Only trust the shape we expect: anything else is ignored rather than shown. */
export function readLookup(raw: unknown): Lookup | null {
  const l = raw as Lookup | null | undefined;
  if (!l || typeof l !== "object" || !(l.mode in MODE_KEYS) || !Array.isArray(l.sources)) return null;
  return { ...l, sources: l.sources.filter((s) => s && typeof s.id === "string" && typeof s.status === "string") };
}

/** A badge tone: plain information, or a soft warning when online was wanted but not available. */
export const badgeTone = (l: Lookup) => (l.mode === "offline_fallback" || l.mode === "online_partial" ? "warning" : "info") as "warning" | "info";

export const modeQuery = (offlineOnly: boolean) => (offlineOnly ? "/scan?mode=offline" : "/scan");
