import { useEffect, useState } from "react";
import { apiUrl } from "./api";
import { Banner } from "./components/Banner";
import { Button } from "./components/Button";
import { IconArrowRight, IconCamera, IconLock } from "./components/Icons";
import { useI18n } from "./i18n/context";
import type { MessageKey } from "./i18n/types";

type DashData = {
  usage: Record<string, { used: number; limit: number }>;
  alerts: { records: number; latestMonth: string | null; byAuthority: Record<string, number> } | null;
};

export type View = "dashboard" | "check" | "data" | "research" | "about" | "account";

const LABEL_KEY: Record<string, MessageKey> = {
  scan: "dash.usageScan",
  assist: "dash.usageAssist",
  search: "dash.usageSearch",
};

export function Dashboard({ token, go }: { token: string; go: (v: View) => void }) {
  const { t } = useI18n();
  const [data, setData] = useState<DashData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch(apiUrl("/dashboard"), { headers: { authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData, () => setError(true));
  }, [token]);

  return (
    <section className="space-y-8">
      <div className="mg-hero space-y-5 p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <span className="mg-stamp text-(--accent)">MediGuard Desk</span>
            <h1>{t("dash.title")}</h1>
            <p className="max-w-2xl text-(--muted)">{t("dash.subtitle")}</p>
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-(--line) pt-4 sm:flex-row sm:items-center sm:justify-between">
          <Button size="lg" fullWidth className="sm:w-auto" onClick={() => go("check")}>
            <IconCamera size={20} />
            <span>{t("dash.cta")}</span>
            <IconArrowRight size={18} />
          </Button>
          <span className="flex items-center gap-1.5 text-sm text-(--muted)">
            <IconLock size={16} />
            <span>{t("footer.photosNotSaved")}</span>
          </span>
        </div>
      </div>

      {error && (
        <Banner tone="danger" role="alert">
          {t("dash.loadError")}
        </Banner>
      )}

      {/* Open editorial pharmacy ledger instead of 3 boxed SaaS cards */}
      <div className="grid gap-8 border-t border-(--line-strong) pt-6 md:grid-cols-3 md:gap-0 md:divide-x md:divide-(--line)">
        <div className="space-y-3 md:pr-6">
          <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-(--muted)">
            {t("dash.usageTitle")}
          </h2>
          {data ? (
            <ul className="space-y-3.5">
              {Object.entries(data.usage).map(([k, v]) => {
                const pct = v.limit > 0 ? Math.min(100, Math.round((v.used / v.limit) * 100)) : 0;
                return (
                  <li key={k} className="space-y-1">
                    <div className="flex justify-between gap-2 text-base">
                      <span>{LABEL_KEY[k] ? t(LABEL_KEY[k]) : k}</span>
                      <span className="font-mono text-sm font-bold text-(--ink)">
                        {t("dash.usageCount", { used: v.used, limit: v.limit })}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden border border-(--line-strong)/60 bg-(--panel-2)" aria-hidden="true">
                      <div className="h-full bg-(--accent)" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            !error && (
              <div className="space-y-3" aria-label={t("dash.loading")}>
                <div className="mg-skeleton h-8 w-full" />
                <div className="mg-skeleton h-8 w-full" />
              </div>
            )
          )}
          <p className="text-sm text-(--muted)">{t("dash.usageReset")}</p>
        </div>

        <div className="space-y-3 md:px-6">
          <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-(--muted)">
            {t("dash.alertsTitle")}
          </h2>
          {data ? (
            data.alerts && data.alerts.records > 0 ? (
              <div className="space-y-1">
                <p className="font-display text-3xl font-bold leading-none text-(--ink)">
                  {data.alerts.records.toLocaleString()}
                </p>
                <p className="text-sm text-(--muted)">
                  {t("dash.alertsLoaded", {
                    count: data.alerts.records.toLocaleString(),
                    month: data.alerts.latestMonth ?? "",
                  })}
                </p>
                <p className="font-mono text-xs text-(--muted)">
                  {Object.entries(data.alerts.byAuthority)
                    .map(([a, n]) => `${a}: ${n.toLocaleString()}`)
                    .join(" · ")}
                </p>
              </div>
            ) : (
              <Banner tone="info">{t("dash.alertsEmpty")}</Banner>
            )
          ) : (
            !error && (
              <div className="space-y-2" aria-label={t("dash.loading")}>
                <div className="mg-skeleton h-5 w-4/5" />
                <div className="mg-skeleton h-4 w-1/2" />
              </div>
            )
          )}
          <p className="text-sm text-(--muted)">{t("dash.alertsNote")}</p>
          <Button variant="link" onClick={() => go("data")}>
            <span>{t("dash.seeData")}</span>
            <IconArrowRight size={16} />
          </Button>
        </div>

        <div className="space-y-3 md:pl-6">
          <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-(--muted)">
            {t("dash.tipsTitle")}
          </h2>
          <ol className="space-y-2.5 text-(--ink)">
            <li className="flex gap-2.5"><span className="font-mono text-sm font-bold text-(--accent)">1.</span><span>{t("dash.tip1")}</span></li>
            <li className="flex gap-2.5"><span className="font-mono text-sm font-bold text-(--accent)">2.</span><span>{t("dash.tip2")}</span></li>
            <li className="flex gap-2.5"><span className="font-mono text-sm font-bold text-(--accent)">3.</span><span>{t("dash.tip3")}</span></li>
          </ol>
        </div>
      </div>
    </section>
  );
}
