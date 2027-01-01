import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/types";
import { badgeTone, MODE_KEYS, SOURCE_KEYS, STATUS_KEYS, type Lookup } from "../lookupView";

/** One short line under the verdict: was this checked online, offline, or did online fail? Information only. */
export function LookupBadge({ lookup }: { lookup: Lookup }) {
  const { t } = useI18n();
  const warn = badgeTone(lookup) === "warning";
  return (
    <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${warn ? "border-(--warn-line,var(--line)) bg-(--panel-2)" : "border-(--line) bg-(--panel-2)/40"}`}>
      {t(MODE_KEYS[lookup.mode] as MessageKey)}
    </p>
  );
}

/** The sources behind the result, for the collapsed details. */
export function LookupDetails({ lookup }: { lookup: Lookup }) {
  const { t } = useI18n();
  const { medicine } = lookup;
  return (
    <div className="space-y-1.5">
      <p className="font-semibold text-(--muted)">{t("lookup.sourcesTitle")}</p>
      <ul className="space-y-1">
        {lookup.sources.map((s) => (
          <li key={s.id}>
            {t((SOURCE_KEYS[s.id] ?? "lookup.source.other") as MessageKey)}: <strong>{t((STATUS_KEYS[s.status] ?? "lookup.status.unavailable") as MessageKey)}</strong>
            {s.asOf ? <span className="text-(--muted)"> ({t("lookup.asOf", { month: s.asOf })})</span> : null}
            {typeof s.entries === "number" && s.entries > 0 ? <span className="text-(--muted)">, {t("lookup.entries", { n: s.entries })}</span> : null}
          </li>
        ))}
      </ul>
      {medicine.readAs && <p>{t("lookup.readAs", { name: medicine.readAs })}</p>}
      {medicine.possibleMatch && <p>{t("lookup.possible", { name: medicine.possibleMatch.name })}</p>}
      <p className="text-(--muted)">{t("lookup.privacy")}</p>
    </div>
  );
}
