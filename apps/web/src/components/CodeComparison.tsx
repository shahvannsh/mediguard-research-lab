import { Badge } from "./Badge";
import { useI18n } from "../i18n/context";
import type { FieldComparison } from "../scanView";

export function CodeComparison({ rows }: { rows: FieldComparison[] }) {
  const { t } = useI18n();
  const hasAny = rows.some((r) => r.printed || r.coded);
  if (!hasAny) return null;

  return (
    <div className="space-y-2.5 rounded-md border border-(--line-strong) bg-(--panel-2)/40 p-3.5">
      <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-(--ink)">{t("compare.title")}</h3>
      <div className="space-y-2">
        {rows.map((row) => {
          const isMismatch = row.status === "mismatch";
          const isMatch = row.status === "match";
          return (
            <div
              key={row.field}
              className={`rounded-[4px] border p-3 ${
                isMismatch
                  ? "border-l-4 border-(--warn-line) bg-(--warn-bg)"
                  : "border-(--line) bg-(--panel)"
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-(--ink)">
                  {row.field === "batch" ? t("compare.batch") : t("compare.expiry")}
                </span>
                <Badge tone={isMismatch ? "warning" : isMatch ? "info" : "neutral"}>
                  {isMismatch ? t("compare.mismatch") : isMatch ? t("compare.match") : t("compare.missing")}
                </Badge>
              </div>
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-[3px] border border-(--line) bg-(--panel-2)/40 px-2.5 py-1.5">
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-(--muted)">{t("compare.colPrinted")}</dt>
                  <dd className={`mt-0.5 break-all font-mono text-base ${row.printed ? "font-bold text-(--ink)" : "text-(--muted) italic font-sans text-sm"}`}>
                    {row.printed ?? t("compare.missing")}
                  </dd>
                </div>
                <div className="rounded-[3px] border border-(--line) bg-(--panel-2)/40 px-2.5 py-1.5">
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-(--muted)">{t("compare.colCode")}</dt>
                  <dd className={`mt-0.5 break-all font-mono text-base ${row.coded ? "font-bold text-(--ink)" : "text-(--muted) italic font-sans text-sm"}`}>
                    {row.coded ?? t("compare.missing")}
                  </dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>
      <p className="text-sm text-(--muted)">{t("compare.note")}</p>
    </div>
  );
}
