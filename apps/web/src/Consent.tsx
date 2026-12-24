import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

type Details = { authorization_id: string; client: { name: string; uri: string }; scope: string };
const go = (url: string) => { const u = new URL(url); if (u.protocol === "https:" || u.protocol === "http:") window.location.assign(u.href); };

/** Approval page for connecting an AI app. Supabase starts the flow and sends the user here with ?authorization_id=... */
export function Consent({ supabase }: { supabase: SupabaseClient }) {
  const id = new URLSearchParams(window.location.search).get("authorization_id");
  const [details, setDetails] = useState<Details | null>(null), [msg, setMsg] = useState(id ? "Loading…" : "This link is not valid. Start again from your AI app."), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!id) return;
    supabase.auth.oauth.getAuthorizationDetails(id).then(({ data, error }) => {
      if (error || !data) return setMsg("This request is not valid or has expired. Start again from your AI app.");
      if ("redirect_url" in data) return go(data.redirect_url);   // already approved earlier
      setDetails(data as Details); setMsg("");
    }, () => setMsg("Could not load the request. Try again."));
  }, [id, supabase]);

  async function decide(approve: boolean) {
    setBusy(true);
    try {
      const { data, error } = approve ? await supabase.auth.oauth.approveAuthorization(id!) : await supabase.auth.oauth.denyAuthorization(id!);
      if (error || !data?.redirect_url) throw new Error();
      go(data.redirect_url);
    } catch { setMsg("That did not work. Start again from your AI app."); setBusy(false); }
  }
  return (
    <section className="mx-auto max-w-lg space-y-4 rounded-xl border border-(--line) bg-(--panel) p-6">
      <h1>Connect an AI app</h1>
      {msg && <p role="status">{msg}</p>}
      {details && <>
        <p><strong>{details.client.name}</strong> wants to connect to your MediGuard account.</p>
        <div><h2 className="font-semibold">It will be able to</h2>
          <ul className="list-disc pl-5"><li>Search official medicine alert lists</li><li>Check a product and batch number against them</li></ul></div>
        <div><h2 className="font-semibold">It will not be able to</h2>
          <ul className="list-disc pl-5"><li>See your photos, projects or files</li><li>Change or delete anything</li><li>Use your account for anything else</li></ul></div>
        <p className="text-sm text-(--muted)">Only connect apps you trust. You can disconnect any time. The AI app, not MediGuard, writes its own answers, so MediGuard cannot control how it words them. Requested access: {details.scope || "none listed"}.</p>
        <span className="flex gap-4"><button className="btn" disabled={busy} onClick={() => decide(true)}>Allow</button><button className="link" disabled={busy} onClick={() => decide(false)}>Deny</button></span>
      </>}
    </section>
  );
}
