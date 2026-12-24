import { apiUrl } from "./api";
import { useState } from "react";

export function Account({ token, onDeleted }: { token: string; onDeleted: () => void }) {
  const [text, setText] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function call(path: string, method = "GET") {
    setBusy(true); setMsg("Working…");
    try {
      const r = await fetch(apiUrl(`/account${path}`), { method, headers: { authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error);
      setMsg("");
      return r;
    } catch (e) { setMsg((e as Error).message || "The request failed."); }
    finally { setBusy(false); }
  }
  async function download() {
    const r = await call("/export");
    if (!r) return;
    const url = URL.createObjectURL(await r.blob());
    Object.assign(document.createElement("a"), { href: url, download: "mediguard-export.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="mt-12 space-y-3 border-t border-(--line) pt-6">
      <h1>Your account</h1>
      <p><button className="link" disabled={busy} onClick={download}>Export project data (JSON)</button></p>
      <label className="block">To delete your account and projects permanently, type DELETE
        <input className="field" value={text} onChange={(e) => setText(e.target.value)} /></label>
      <button className="link text-(--bad)" disabled={busy || text !== "DELETE"}
        onClick={async () => { if (await call("?confirm=DELETE", "DELETE")) onDeleted(); }}>Delete my account</button>
      <p role="status">{msg}</p>
    </section>
  );
}
