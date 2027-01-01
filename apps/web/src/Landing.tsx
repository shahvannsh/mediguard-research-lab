import type { ReactNode } from "react";
import { About } from "./About";
import { Card } from "./components/Card";
import { IconAlertTriangle, IconCamera, IconCheck, IconDatabase, IconLock, IconSearch, IconShieldInfo, IconX } from "./components/Icons";
import { useI18n } from "./i18n/context";
import type { MessageKey } from "./i18n/types";

const STEPS: [string, MessageKey, MessageKey, ReactNode][] = [
  ["01", "landing.step1.title", "landing.step1.body", <IconCamera size={20} />],
  ["02", "landing.step2.title", "landing.step2.body", <IconSearch size={20} />],
  ["03", "landing.step3.title", "landing.step3.body", <IconShieldInfo size={20} />],
];

/** Public landing page styled like an editorial clinical field guide. `auth` is the sign-in form. */
export function Landing({ auth }: { auth: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="space-y-12 pb-10 sm:space-y-16">
      <section className="grid items-start gap-8 border-b-[1.5px] border-(--ink) pb-10 md:grid-cols-12 md:gap-10">
        <div className="space-y-5 md:col-span-7">
          <p className="mg-stamp text-(--accent)">{t("landing.eyebrow")}</p>
          <h1 className="!text-4xl !leading-[1.08] !tracking-tight sm:!text-5xl">{t("landing.title")}</h1>
          <p className="max-w-xl text-base leading-relaxed text-(--muted) sm:text-lg">{t("landing.subtitle")}</p>
          <p className="border-l-2 border-(--ink) pl-3 text-sm font-semibold text-(--ink)">{t("landing.disclaimer")}</p>
          <ul className="grid gap-2 pt-1 text-sm text-(--muted) sm:grid-cols-1">
            <li className="flex items-center gap-2.5">
              <IconLock size={16} className="text-(--accent)" />
              <span>{t("landing.trustPhotos")}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <IconDatabase size={16} className="text-(--accent)" />
              <span>{t("landing.trustSources")}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <IconShieldInfo size={16} className="text-(--accent)" />
              <span>{t("landing.trustNotOfficial")}</span>
            </li>
          </ul>
        </div>
        <div className="md:col-span-5">
          <Card variant="hero" padded className="!p-5 sm:!p-6">
            {auth}
          </Card>
        </div>
      </section>

      <section aria-labelledby="how-h" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-(--line-strong) pb-2">
          <h2 id="how-h" className="font-display text-2xl font-bold sm:text-3xl">
            {t("landing.howTitle")}
          </h2>
          <span className="font-mono text-xs uppercase tracking-widest text-(--muted)">01 — 03</span>
        </div>

        <div className="grid gap-6 md:grid-cols-3 md:gap-0 md:divide-x md:divide-(--line)">
          {STEPS.map(([n, titleKey, bodyKey, icon], idx) => (
            <div key={n} className={`space-y-2.5 ${idx === 0 ? "md:pr-6" : idx === 1 ? "md:px-6" : "md:pl-6"}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-3xl font-bold text-(--accent)">{n}</span>
                <span className="text-(--muted)" aria-hidden="true">{icon}</span>
              </div>
              <h3 className="font-display text-xl font-bold">{t(titleKey)}</h3>
              <p className="text-(--muted)">{t(bodyKey)}</p>
            </div>
          ))}
        </div>

        {/* Physical inspection-ticket specimen preview */}
        <div className="mg-ticket relative space-y-3 border-dashed p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-(--line-strong) pb-2.5">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-(--muted)">
              {t("landing.sampleLabel")}
            </span>
            <span className="mg-stamp text-(--muted)">DEMO</span>
          </div>
          <div className="flex items-start gap-3 border-l-[5px] border-(--warn-line) bg-(--warn-bg) px-3.5 py-3 text-(--warn)">
            <IconAlertTriangle size={22} className="mt-0.5 shrink-0" />
            <div className="space-y-1">
              <p className="font-display text-xl font-bold leading-snug">{t("verdict.warning_signs")}</p>
              <p className="font-mono text-sm text-(--ink)">{t("landing.sampleBatch")}</p>
            </div>
          </div>
          <p className="text-sm text-(--muted)">{t("landing.sampleNote")}</p>
        </div>
      </section>

      <About />

      <section aria-labelledby="limits-h" className="space-y-5">
        <div className="border-b border-(--line-strong) pb-2">
          <h2 id="limits-h" className="font-display text-2xl font-bold sm:text-3xl">
            {t("landing.limitsTitle")}
          </h2>
        </div>
        <div className="grid gap-6 md:grid-cols-2 md:gap-0 md:divide-x md:divide-(--line)">
          <div className="space-y-3 md:pr-8">
            <h3 className="flex items-center gap-2 font-display text-xl font-bold text-(--caution)">
              <IconCheck size={20} />
              <span>{t("landing.canTitle")}</span>
            </h3>
            <ul className="space-y-2 border-t border-(--line) pt-3 text-(--ink)">
              <li>— {t("landing.can1")}</li>
              <li>— {t("landing.can2")}</li>
              <li>— {t("landing.can3")}</li>
              <li>— {t("landing.can4")}</li>
            </ul>
          </div>
          <div className="space-y-3 md:pl-8">
            <h3 className="flex items-center gap-2 font-display text-xl font-bold text-(--bad)">
              <IconX size={20} />
              <span>{t("landing.cannotTitle")}</span>
            </h3>
            <ul className="space-y-2 border-t border-(--line) pt-3 text-(--ink)">
              <li>— {t("landing.cannot1")}</li>
              <li>— {t("landing.cannot2")}</li>
              <li>— {t("landing.cannot3")}</li>
              <li>— {t("landing.cannot4")}</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
