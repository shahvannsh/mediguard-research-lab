import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Banner } from "./components/Banner";
import { Button } from "./components/Button";
import { Card } from "./components/Card";
import { IconCheck, IconLock, IconX } from "./components/Icons";
import { Spinner } from "./components/Spinner";
import { useI18n } from "./i18n/context";

type Details = { authorization_id: string; client: { name: string; uri: string }; scope: string };

const go = (url: string) => {
  const u = new URL(url);
  if (u.protocol === "https:" || u.protocol === "http:") window.location.assign(u.href);
};

/** Approval page for connecting an AI app. Supabase starts the flow and sends the user here with ?authorization_id=... */
export function Consent({ supabase }: { supabase: SupabaseClient }) {
  const { t } = useI18n();
  const id = new URLSearchParams(window.location.search).get("authorization_id");
  const [details, setDetails] = useState<Details | null>(null);
  const [msg, setMsg] = useState(id ? t("consent.loading") : t("consent.invalid"));
  const [isErr, setIsErr] = useState(!id);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    supabase.auth.oauth.getAuthorizationDetails(id).then(
      ({ data, error }) => {
        if (error || !data) {
          setIsErr(true);
          setMsg(t("consent.expired"));
          return;
        }
        if ("redirect_url" in data) {
          go(data.redirect_url);
          return;
        }
        setDetails(data as Details);
        setMsg("");
        setIsErr(false);
      },
      () => {
        setIsErr(true);
        setMsg(t("consent.loadError"));
      },
    );
  }, [id, supabase, t]);

  async function decide(approve: boolean) {
    setBusy(true);
    try {
      const { data, error } = approve
        ? await supabase.auth.oauth.approveAuthorization(id!)
        : await supabase.auth.oauth.denyAuthorization(id!);
      if (error || !data?.redirect_url) throw new Error();
      go(data.redirect_url);
    } catch {
      setIsErr(true);
      setMsg(t("consent.actionError"));
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-2.5">
        <IconLock size={24} className="text-(--accent)" />
        <h1>{t("consent.title")}</h1>
      </div>

      {msg && (
        <Banner tone={isErr ? "warning" : "info"} role={isErr ? "alert" : "status"}>
          {msg}
        </Banner>
      )}

      {details && (
        <>
          <p className="text-lg">
            <strong>{details.client.name}</strong> {t("consent.wantsToConnect")}
          </p>

          <div className="space-y-3">
            <div className="rounded-xl border border-(--line) bg-(--panel-2)/50 p-3.5">
              <h2 className="flex items-center gap-2 font-semibold text-(--caution)">
                <IconCheck size={18} />
                <span>{t("consent.canTitle")}</span>
              </h2>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-(--ink)">
                <li>{t("consent.can1")}</li>
                <li>{t("consent.can2")}</li>
              </ul>
            </div>

            <div className="rounded-xl border border-(--line) bg-(--panel-2)/50 p-3.5">
              <h2 className="flex items-center gap-2 font-semibold text-(--bad)">
                <IconX size={18} />
                <span>{t("consent.cannotTitle")}</span>
              </h2>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-(--ink)">
                <li>{t("consent.cannot1")}</li>
                <li>{t("consent.cannot2")}</li>
                <li>{t("consent.cannot3")}</li>
              </ul>
            </div>
          </div>

          <p className="text-sm text-(--muted)">
            {t("consent.disclaimer", { scope: details.scope || t("consent.noScope") })}
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="lg" fullWidth className="sm:w-auto" disabled={busy} onClick={() => decide(true)}>
              {busy ? <Spinner /> : <IconCheck size={18} />}
              <span>{t("consent.allow")}</span>
            </Button>
            <Button variant="secondary" size="lg" fullWidth className="sm:w-auto" disabled={busy} onClick={() => decide(false)}>
              <IconX size={18} />
              <span>{t("consent.deny")}</span>
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
