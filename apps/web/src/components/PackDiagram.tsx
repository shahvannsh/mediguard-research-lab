import { useI18n } from "../i18n/context";
import { IconChevronDown } from "./Icons";

/** Simple inline SVG guide showing where to look for batch, expiry, and QR on a typical medicine strip. */
export function PackDiagram() {
  const { t } = useI18n();
  return (
    <details className="rounded-md border border-(--line-strong)/70 bg-(--panel)">
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-4 py-3 font-medium text-(--accent)">
        <span>{t("packGuide.summary")}</span>
        <IconChevronDown size={18} />
      </summary>
      <div className="space-y-3 border-t border-(--line) p-4">
        <div className="overflow-hidden rounded-xl border border-(--line) bg-(--panel-2)/50 p-3">
          <svg
            viewBox="0 0 360 156"
            className="mx-auto w-full max-w-md"
            role="img"
            aria-label={t("packGuide.summary")}
          >
            {/* Foil strip body */}
            <rect x="16" y="20" width="328" height="114" rx="12" fill="var(--panel)" stroke="var(--line-strong)" strokeWidth="2" />
            <rect x="28" y="34" width="206" height="16" rx="4" fill="var(--panel-2)" />
            <text x="36" y="46" fontSize="10" fill="var(--muted)" fontFamily="sans-serif">
              SAMPLE MEDICINE 500 mg (back of strip)
            </text>

            {/* Batch highlight */}
            <rect x="28" y="62" width="145" height="24" rx="6" fill="var(--warn-bg)" stroke="var(--warn-line)" strokeWidth="1.5" />
            <text x="36" y="78" fontSize="12" fontWeight="700" fill="var(--warn)" fontFamily="monospace">
              B.No: AB1234
            </text>
            <circle cx="182" cy="74" r="9" fill="var(--accent)" />
            <text x="182" y="78" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--on)" fontFamily="sans-serif">
              1
            </text>

            {/* Expiry highlight */}
            <rect x="28" y="96" width="145" height="24" rx="6" fill="var(--info-bg)" stroke="var(--info-line)" strokeWidth="1.5" />
            <text x="36" y="112" fontSize="12" fontWeight="700" fill="var(--info)" fontFamily="monospace">
              EXP: 12/2028
            </text>
            <circle cx="182" cy="108" r="9" fill="var(--accent)" />
            <text x="182" y="112" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--on)" fontFamily="sans-serif">
              2
            </text>

            {/* QR highlight */}
            <rect x="242" y="44" width="76" height="76" rx="8" fill="var(--caution-bg)" stroke="var(--caution-line)" strokeWidth="1.5" strokeDasharray="4 3" />
            <rect x="252" y="54" width="18" height="18" fill="var(--ink)" />
            <rect x="290" y="54" width="18" height="18" fill="var(--ink)" />
            <rect x="252" y="92" width="18" height="18" fill="var(--ink)" />
            <rect x="276" y="78" width="10" height="10" fill="var(--ink)" />
            <rect x="292" y="88" width="14" height="14" fill="var(--ink)" />
            <rect x="276" y="58" width="8" height="12" fill="var(--ink)" />
            <rect x="274" y="98" width="10" height="10" fill="var(--ink)" />
            <circle cx="230" cy="82" r="9" fill="var(--accent)" />
            <text x="230" y="86" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--on)" fontFamily="sans-serif">
              3
            </text>
          </svg>
        </div>

        <ol className="space-y-1.5 text-sm text-(--ink)">
          <li className="flex items-center gap-2">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-(--accent) text-xs font-bold text-(--on)">1</span>
            <span>{t("packGuide.batch")}</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-(--accent) text-xs font-bold text-(--on)">2</span>
            <span>{t("packGuide.expiry")}</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-(--accent) text-xs font-bold text-(--on)">3</span>
            <span>{t("packGuide.qr")}</span>
          </li>
        </ol>

        <p className="text-sm text-(--muted)">{t("packGuide.caption")}</p>
      </div>
    </details>
  );
}
