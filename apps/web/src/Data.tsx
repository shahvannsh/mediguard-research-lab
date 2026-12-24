import { apiUrl } from "./api";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Summary = { records: number; latestMonth: string | null; earliestMonth: string | null; byAuthority: Record<string, number>; byKind: Record<string, number>;
  months: { month: string; count: number }[]; loadedAt: string | null };
type Row = { product: string; batch: string; manufacturer: string; kind: string; month: string; authority: string; source: string };
type Result = { total: number; page: number; pageSize: number; capped: boolean; rows: Row[] };
const KIND: Record<string, string> = { spurious: "Spurious or falsified (fake)", nsq: "Failed lab quality tests" };
const SOURCES: [string, string, string][] = [
  ["CDSCO (India): alerts", "https://cdsco.gov.in/opencms/opencms/en/Notifications/Alerts/", "Monthly lists of drug samples that failed quality tests or were declared spurious."],
  ["CDSCO (India): public NSQ page", "https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug", "CDSCO's searchable page of not-of-standard-quality drugs."],
  ["WHO medical product alerts", "https://www.who.int/news/item/31-08-2021-medical-product-alert-n-5-2021-falsified-covishield-vaccine", "Global alerts about falsified and substandard medicines. This link is one example alert; each entry links to its own alert."],
];
/** Only real https links to official sites are shown as links. */
const safe = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && /(^|\.)(cdsco\.gov\.in|cdscoonline\.gov\.in|who\.int|cdsco\.mohfw\.gov\.in)$/.test(x.hostname) ? x.href : null; } catch { return null; } };

export function Data({ token }: { token: string }) {
  const [sum, setSum] = useState<Summary | null>(null), [res, setRes] = useState<Result | null>(null), [msg, setMsg] = useState("");
  const [f, setF] = useState({ q: "", kind: "", authority: "", month: "" }), [page, setPage] = useState(1), [busy, setBusy] = useState(false);
  const get = useCallback(async (path: string) => {
    const r = await fetch(apiUrl(`/data/${path}`), { headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(r.status === 429 ? "Too many requests. Wait a minute." : "The data could not be loaded right now.");
    return r.json();
  }, [token]);
  const run = useCallback(async (filters: typeof f, p: number) => {
    setBusy(true); setMsg("");
    try { setRes(await get(`search?${new URLSearchParams({ ...filters, page: String(p) })}`)); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  }, [get]);
  useEffect(() => { get("summary").then(setSum, (e: Error) => setMsg(e.message)); run({ q: "", kind: "", authority: "", month: "" }, 1); }, [get, run]);

  const card = "rounded-xl border border-(--line) bg-(--panel) p-5";
  const submit = (e: FormEvent) => { e.preventDefault(); setPage(1); run(f, 1); };
  const go = (p: number) => { setPage(p); run(f, p); };
  const empty = sum !== null && sum.records === 0;
  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-(--line) p-6 md:p-8" style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--accent) 18%, var(--panel)), color-mix(in srgb, var(--accent2) 10%, var(--panel)))" }}>
        <h1>The data MediGuard uses</h1>
        <p className="mt-1 text-(--muted)">When you check a medicine, its batch number is compared with the entries below. Every entry links to the official alert it came from, so you can verify it yourself.</p>
      </div>
      {msg && <p role="alert" className="text-(--bad)">{msg}</p>}

      <div className="grid gap-4 md:grid-cols-3">
        <div className={card}><h2 className="font-semibold">Entries loaded</h2>
          <p className="mt-2 text-3xl font-semibold">{sum ? sum.records.toLocaleString() : "…"}</p>
          {sum && sum.records > 0 && <p className="text-sm text-(--muted)">{sum.earliestMonth} to {sum.latestMonth}. Last loaded {sum.loadedAt}.</p>}</div>
        <div className={card}><h2 className="font-semibold">By source</h2>
          <ul className="mt-2">{sum && Object.entries(sum.byAuthority).map(([a, n]) => <li key={a} className="flex justify-between"><span>{a === "DEMO" ? "DEMO (fictional test data)" : a}</span><span>{n.toLocaleString()}</span></li>)}</ul></div>
        <div className={card}><h2 className="font-semibold">By type</h2>
          <ul className="mt-2">{sum && Object.entries(sum.byKind).map(([k, n]) => <li key={k} className="flex justify-between"><span>{KIND[k] ?? k}</span><span>{n.toLocaleString()}</span></li>)}</ul></div>
      </div>
      {empty && <p className={card}>No alert lists are loaded in this copy of the app yet, so checks are not compared with official alerts.</p>}

      <div className={card}>
        <h2 className="font-semibold">Where the data comes from</h2>
        <ul className="mt-2 space-y-2">{SOURCES.map(([name, url, d]) => <li key={name}><a className="link" href={url} target="_blank" rel="noreferrer">{name}</a><span className="block text-(--muted)">{d}</span></li>)}</ul>
        <p className="mt-3 text-sm text-(--muted)">MediGuard is not an official CDSCO or WHO service. Entries are copied from their public lists and can contain copying mistakes. Always confirm on the official source.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className={card}><h2 className="font-semibold">How it is used</h2>
          <ul className="mt-2 list-disc pl-5 text-(--muted)"><li>A match needs the same batch number and a matching product word from your photo.</li><li>A match shows a warning and links to the source.</li><li>The data is never used to say a medicine is genuine.</li></ul></div>
        <div className={card}><h2 className="font-semibold">What it cannot tell you</h2>
          <ul className="mt-2 list-disc pl-5 text-(--muted)"><li>The lists cover only batches that regulators tested or reported.</li><li>No match does not mean a medicine is safe.</li><li>Counterfeits that were never found are not listed.</li></ul></div>
      </div>

      <div className={card}>
        <h2 className="font-semibold">Search the entries</h2>
        <form onSubmit={submit} className="mt-3 grid gap-3 md:grid-cols-5">
          <label className="md:col-span-2">Product, batch or maker<input className="field" value={f.q} maxLength={100} onChange={(e) => setF({ ...f, q: e.target.value })} /></label>
          <label>Type<select className="field" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="">All</option><option value="spurious">Spurious (fake)</option><option value="nsq">Failed quality tests</option></select></label>
          <label>Source<select className="field" value={f.authority} onChange={(e) => setF({ ...f, authority: e.target.value })}><option value="">All</option><option>CDSCO</option><option>WHO</option></select></label>
          <label>Month<select className="field" value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })}><option value="">All</option>{sum?.months.map((m) => <option key={m.month} value={m.month}>{m.month} ({m.count})</option>)}</select></label>
          <div className="md:col-span-5"><button className="btn" disabled={busy}>Search</button></div>
        </form>
        <p role="status" className="mt-3">{busy ? "Searching…" : res ? `${res.total.toLocaleString()} ${res.total === 1 ? "entry" : "entries"} found.` : ""}{res?.capped && " Showing the first 1,000. Narrow the search to see others."}</p>
        {res && res.rows.length > 0 && <div className="overflow-x-auto"><table className="mt-2 w-full text-left text-sm">
          <caption className="sr-only">Alert entries</caption>
          <thead><tr>{["Product", "Batch", "Type", "Month", "Source", "Official page"].map((h) => <th key={h} scope="col" className="border-b border-(--line) p-2">{h}</th>)}</tr></thead>
          <tbody>{res.rows.map((r, i) => <tr key={i} className="align-top">
            <td className="border-b border-(--line) p-2">{r.product}{r.manufacturer && <span className="block text-(--muted)">{r.manufacturer}</span>}</td>
            <td className="border-b border-(--line) p-2 break-all">{r.batch}</td>
            <td className="border-b border-(--line) p-2">{KIND[r.kind] ?? r.kind}</td>
            <td className="border-b border-(--line) p-2">{r.month}</td>
            <td className="border-b border-(--line) p-2">{r.authority === "DEMO" ? "DEMO (fictional)" : r.authority}</td>
            <td className="border-b border-(--line) p-2">{safe(r.source) ? <a className="link" href={safe(r.source)!} target="_blank" rel="noreferrer">View source</a> : "No official link"}</td></tr>)}</tbody></table></div>}
        {res && res.total > res.pageSize && <p className="mt-3 flex items-center gap-4">
          <button className="link" disabled={busy || page <= 1} onClick={() => go(page - 1)}>Previous</button>
          <span>Page {page} of {Math.min(40, Math.ceil(res.total / res.pageSize))}</span>
          <button className="link" disabled={busy || page >= Math.min(40, Math.ceil(res.total / res.pageSize))} onClick={() => go(page + 1)}>Next</button></p>}
      </div>
    </section>
  );
}
