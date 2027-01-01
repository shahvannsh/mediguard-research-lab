import { useState } from "react";
import { apiUrl } from "./api";
import { Banner } from "./components/Banner";
import { Button } from "./components/Button";
import { Card } from "./components/Card";
import { Field, Input } from "./components/Field";
import { IconDownload, IconTrash, IconUser } from "./components/Icons";
import { Spinner } from "./components/Spinner";
import { useI18n } from "./i18n/context";

export function Account({ token, onDeleted }: { token: string; onDeleted: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [isErr, setIsErr] = useState(false);
  const [busy, setBusy] = useState(false);

  async function call(path: string, method = "GET") {
    setBusy(true);
    setMsg(t("account.working"));
    setIsErr(false);
    try {
      const r = await fetch(apiUrl(`/account${path}`), { method, headers: { authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error);
      setMsg("");
      return r;
    } catch (e) {
      setIsErr(true);
      setMsg((e as Error).message || t("account.failed"));
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const r = await call("/export");
    if (!r) return;
    const url = URL.createObjectURL(await r.blob());
    Object.assign(document.createElement("a"), { href: url, download: "mediguard-export.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div className="space-y-1.5">
        <h1 className="flex items-center gap-2.5">
          <IconUser size={28} className="text-(--accent)" />
          <span>{t("account.title")}</span>
        </h1>
        <p className="text-(--muted)">{t("account.subtitle")}</p>
      </div>

      {msg && (
        <Banner tone={isErr ? "danger" : "info"} role={isErr ? "alert" : "status"}>
          {msg}
        </Banner>
      )}

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">{t("account.exportTitle")}</h2>
        <p className="text-(--muted)">{t("account.exportBody")}</p>
        <Button variant="secondary" disabled={busy} onClick={download}>
          {busy ? <Spinner /> : <IconDownload size={18} />}
          <span>{t("account.exportBtn")}</span>
        </Button>
      </Card>

      <Card variant="danger" className="space-y-4">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-(--bad)">
            <IconTrash size={20} />
            <span>{t("account.deleteTitle")}</span>
          </h2>
          <p className="text-(--ink)">{t("account.deleteBody")}</p>
        </div>

        <Field label={t("account.deleteLabel")}>
          {(id) => <Input id={id} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />}
        </Field>

        <Button
          variant="danger"
          disabled={busy || text !== "DELETE"}
          onClick={async () => {
            if (await call("?confirm=DELETE", "DELETE")) onDeleted();
          }}
        >
          <IconTrash size={18} />
          <span>{t("account.deleteBtn")}</span>
        </Button>
      </Card>
    </section>
  );
}
