import { useEffect, useState } from "react";
import { useI18n } from "../i18n/context";
import { Banner } from "./Banner";
import { IconWifiOff } from "./Icons";

/** Shows a calm warning banner when the browser reports no internet connection. */
export function OfflineBanner() {
  const { t } = useI18n();
  const [offline, setOffline] = useState(() => (typeof navigator !== "undefined" ? !navigator.onLine : false));

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  if (!offline) return null;

  return (
    <Banner tone="warning" role="alert" className="mb-4">
      <div className="flex items-start gap-2">
        <IconWifiOff size={18} className="mt-0.5 shrink-0" />
        <div>
          <strong className="font-semibold">{t("offline.title")}</strong>{" "}
          <span>{t("offline.body")}</span>
        </div>
      </div>
    </Banner>
  );
}
