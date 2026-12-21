import { useEffect, useState } from "react";

type Data = { usage: Record<string, { used: number; limit: number }>; alerts: { records: number; latestMonth: string | null; byAuthority: Record<string, number> } | null };
export type View = "dashboard" | "check" | "research" | "about" | "account";
const LABEL: Record<string, string> = { scan: "Medicine checks", assist: "AI helper requests", search: "Literature searches" };

export function Dashboard({ token, go }: { token: string; go: (v: View) => void }) {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(false);
  useEffect(() => {
    fetch("/api/dashboard", { headers: { authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData, () => setError(true));
  }, [token]);
  const card = "rounded-xl border border-(--line) bg-(--panel) p-5";
  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-(--line) p-6 md:p-8"
        style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--accent) 18%, var(--panel)), color-mix(in srgb, var(--accent2) 10%, var(--panel)))" }}>
        <h1>Your dashboard</h1>
        <p className="mt-1 text-(--muted)">Check a medicine pack for warning signs. Results are not saved, so nothing from your checks is listed here.</p>
        <button className="btn mt-4" onClick={() => go("check")}>Check a medicine</button>
      </div>
      {error && <p role="alert" className="text-(--bad)">The dashboard numbers could not be loaded. You can still check a medicine.</p>}
      <div className="grid gap-4 md:grid-cols-3">
        <div className={card}>
          <h2 className="font-semibold">Your use today</h2>
          {data ? <ul className="mt-2 space-y-1">{Object.entries(data.usage).map(([k, v]) =>
            <li key={k} className="flex justify-between gap-2"><span>{LABEL[k] ?? k}</span><span>{v.used} of {v.limit}</span></li>)}</ul> : !error && <p>Loading…</p>}
          <p className="mt-2 text-sm text-(--muted)">Daily limits reset at midnight UTC.</p>
        </div>
        <div className={card}>
          <h2 className="font-semibold">Official alert data</h2>
          {data ? (data.alerts && data.alerts.records > 0
            ? <p className="mt-2">{data.alerts.records.toLocaleString()} alert entries loaded, up to {data.alerts.latestMonth}.
                <span className="block text-sm text-(--muted)">{Object.entries(data.alerts.byAuthority).map(([a, n]) => `${a}: ${n}`).join(" · ")}</span></p>
            : <p className="mt-2">No alert lists are loaded yet, so batches are not compared with official alerts.</p>) : !error && <p>Loading…</p>}
          <p className="mt-2 text-sm text-(--muted)">Alert lists cover only sampled batches. No match does not mean a medicine is safe.</p>
        </div>
        <div className={card}>
          <h2 className="font-semibold">Before you check</h2>
          <ul className="mt-2 list-disc pl-5 text-(--muted)"><li>Photograph the batch and expiry print up close</li><li>Use bright, even light and avoid foil glare</li><li>Include the whole QR code if there is one</li></ul>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className={card}><h2 className="font-semibold">Research tools</h2>
          <p className="mt-1 text-(--muted)">Projects, datasets, literature search and the manuscript for the MediGuard paper.</p>
          <button className="link mt-2" onClick={() => go("research")}>Open research tools</button></div>
        <div className={card}><h2 className="font-semibold">About MediGuard</h2>
          <p className="mt-1 text-(--muted)">Our mission, our vision and what MediGuard can and cannot do.</p>
          <button className="link mt-2" onClick={() => go("about")}>Read more</button></div>
      </div>
    </section>
  );
}
