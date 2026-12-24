import { apiUrl } from "./api";
import { useEffect, useRef, useState } from "react";
import { HELP_OPTIONS } from "./helpOptions";
import { LiveScan } from "./LiveScan";
import { inspect } from "./photoCheck";

type Finding = { level: string; text: string };
type Scan = { url?: string; readMs?: number; totalMs?: number; fromCode?: { gtin: string | null; batch: string | null; expiry: string | null } | null; codes: string[]; read: { batch: string | null; expiry: string | null }; ocrText: string; result: { verdict: string; findings: Finding[]; advice: string } };
type Help = { meaning: string[]; issues: { category: string; text: string }[]; advice: string[]; questions: string[]; escalate: boolean; urgent_medical: boolean; ai: boolean };
const VERDICT: Record<string, string> = {
  warning_signs: "Warning signs found",
  no_warning_signs_found: "No warning signs found (this does not prove the medicine is genuine)",
  could_not_check: "Could not check this medicine",
};
const GOOD: [string, string, string][] = [
  ["good-1", "A sharp, well-lit photo of a whole pack showing the name, batch number, expiry date and a complete QR code", "the whole label, sharp, with the QR code fully in view"],
  ["good-2", "A sharp close-up of the batch number and expiry lines with every character readable", "a close-up of the batch and expiry print, nothing cut off"],
];
const BAD: [string, string, string][] = [
  ["bad-blurry", "A blurred photo of a pack where the text and QR code cannot be read", "blurry, out of focus or shaky"],
  ["bad-dark", "A very dark photo of a pack where the print is barely visible", "too dark, or a shadow over the print"],
  ["bad-glare", "A pack photo with a bright reflection washing out the end of the batch and expiry lines", "glare on shiny foil or plastic hiding the print"],
  ["bad-cropped", "A photo of a pack cropped so the QR code and the bottom of the label are cut off", "codes or lines cut off at the edge"],
  ["bad-tiny", "A tiny low-resolution pack picture enlarged until it is blocky, like an image saved from a website", "tiny or low-resolution, such as pictures saved from the web"],
  ["bad-angled", "A pack photographed at a steep angle so the text is stretched and cut off", "taken at a steep angle"],
  ["bad-tablets", "Loose white tablets on a table with no packaging or printed text", "loose tablets only: nothing printed to read"],
];
const CATEGORY: Record<string, string> = { expiry: "Expiry", batch_or_code_mismatch: "Batch or code mismatch", alert_list_match: "Official alert match",
  unreadable_photo: "Photo problem", packaging_concern: "Packaging concern", possible_counterfeit_signs: "Possible counterfeit signs", other: "Other" };

/** Resizes and re-encodes in the browser: smaller upload, and photo metadata such as location is dropped. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error())), "image/jpeg", 0.9));
}

export function Scan({ token }: { token: string }) {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [scans, setScans] = useState<Scan[]>([]);
  const [help, setHelp] = useState<Help | null>(null), [answers, setAnswers] = useState<string[]>([]), [, setRound] = useState(1);
  const auth = { authorization: `Bearer ${token}` };
  const [live, setLive] = useState(false);
  const scansRef = useRef<Scan[]>([]);
  scansRef.current = scans;
  const [pending, setPending] = useState<{ file: File; url: string; hints: string[]; add: boolean } | null>(null);
  // Photo addresses are released when a photo is discarded or replaced, not when its scan starts: results still show them.
  useEffect(() => () => { scansRef.current.forEach((s) => s.url && URL.revokeObjectURL(s.url)); }, []);
  async function choose(file: File | undefined, add: boolean) {
    if (!file) return;
    setMsg("");
    if (pending) URL.revokeObjectURL(pending.url);
    const url = URL.createObjectURL(file);
    setPending({ file, url, hints: await inspect(file).catch(() => []), add });
  }

  async function pick(file: File | undefined, add: boolean) {
    if (!file) return;
    setPending(null);
    setBusy(true); setMsg("Reading the photo. This can take up to a minute…");
    try {
      const started = performance.now();
      const r = await fetch(apiUrl("/scan"), { method: "POST", headers: auth, body: await shrink(file) });
      if (!r.ok) throw new Error(r.status === 422 ? "That photo could not be read. Try a clearer, well-lit photo of the label." : r.status === 429 ? "Too many scans. Wait a minute and try again." : r.status === 503 ? "The checker is busy right now. Try again in a minute." : "");
      const scan = { ...(await r.json() as Scan), url: pending?.url, totalMs: Math.round(performance.now() - started) };
      if (!add) scans.forEach((s) => s.url && URL.revokeObjectURL(s.url));
      setScans(add ? [...scans, scan].slice(-3) : [scan]);
      if (!add) { setHelp(null); setAnswers([]); setRound(1); }
      setMsg("");
    } catch (e) { setMsg((e as Error).message || "The scan failed. Try again."); }
    finally { setBusy(false); }
  }

  async function ask(nextRound: number, given: { q: string; a: string }[]) {
    setBusy(true); setMsg("Asking the AI helper…");
    try {
      const body = { round: nextRound, answers: given, scans: scans.map((s) => ({ verdict: s.result.verdict, findings: s.result.findings,
        batch: s.read.batch, expiry: s.read.expiry, ocrText: s.ocrText, codes: s.codes })) };
      const r = await fetch(apiUrl("/assist"), { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(r.status === 429 ? "Too many requests. Wait a minute." : r.status === 503 ? (((await r.json().catch(() => ({}))) as { error?: string }).error === "busy" ? "The AI helper is busy right now. Try again in a minute." : "AI help is not set up yet.") : "AI help is unavailable right now. The checks above still apply.");
      const h = await r.json() as Help;
      setHelp(h); setRound(nextRound); setAnswers(h.questions.map(() => "")); setMsg("");
    } catch (e) { setMsg((e as Error).message || "AI help failed."); }
    finally { setBusy(false); }
  }

  const last = scans[scans.length - 1], worst = scans.some((s) => s.result.verdict === "warning_signs") || help?.escalate;
  const headline = worst ? "warning_signs" : scans.every((s) => s.result.verdict === "could_not_check") ? "could_not_check" : last?.result.verdict;
  return (
    <section className="mt-8 space-y-4">
      <h1>Check a medicine</h1>
      <p>Photograph the strip or box so the batch number, expiry date and any QR code are sharp. Photos are checked and not saved.</p>
      <div className="flex flex-wrap gap-3"><button className="btn" disabled={busy} onClick={() => setLive(!live)}>{live ? "Close live camera" : "Live scan with the camera"}</button>
        <span className="self-center text-sm text-(--muted)">or choose a photo below</span></div>
      {live && <LiveScan onClose={() => setLive(false)} onCapture={(f) => { setLive(false); choose(f, false); }} />}
      <label className="block">Photo of the pack
        <input className="field" type="file" accept="image/*" capture="environment" disabled={busy} onChange={(e) => { choose(e.target.files?.[0], false); e.target.value = ""; }} /></label>
      <details open={!last} className="rounded-md border border-(--line) p-3">
        <summary className="link">Which photos work, and which do not</summary>
        <p className="mt-2 text-sm text-(--muted)">The pictures below are drawings of a fictional pack, not real products.</p>
        <h3 className="mt-3 font-semibold">✔ Works well</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {GOOD.map(([file, alt, caption]) => <figure key={file} className="rounded-lg border border-(--line) bg-(--panel) p-2">
            <img src={`/examples/${file}.jpg`} alt={alt} loading="lazy" className="w-full rounded" />
            <figcaption className="mt-1 text-sm"><strong>✔ Good:</strong> {caption}</figcaption></figure>)}
        </div>
        <ul className="mt-2 list-disc pl-5"><li>Close-up, sharp and in focus, in bright even light</li><li>Batch number and expiry date clearly visible</li>
          <li>The whole QR code or barcode inside the frame, flat on</li><li>A photo you took yourself of the real pack, held flat and straight</li></ul>
        <h3 className="mt-4 font-semibold">✘ Does not work</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BAD.map(([file, alt, caption]) => <figure key={file} className="rounded-lg border border-(--line) bg-(--panel) p-2">
            <img src={`/examples/${file}.jpg`} alt={alt} loading="lazy" className="w-full rounded" />
            <figcaption className="mt-1 text-sm"><strong>✘ Avoid:</strong> {caption}</figcaption></figure>)}
        </div>
        <ul className="mt-2 list-disc pl-5"><li>Pictures saved from websites or catalogs, and photos of another screen</li><li>Curved or crumpled packs</li>
          <li>Only the brand name or a front view with no batch or expiry</li><li>Loose tablets with no strip or box: nothing printed can be read</li></ul>
        <p className="mt-2 text-sm text-(--muted)">Even a good photo cannot prove a medicine is genuine. Reading text from photos can be wrong, so compare the results with the pack. Photos are checked and not saved.</p>
      </details>
      {pending && <div className="space-y-2 rounded-md border border-(--line) p-3">
        <img src={pending.url} alt="Preview of the pack you chose" className="max-h-72 rounded border border-(--line)" />
        {pending.hints.length > 0 ? <div role="status"><p className="font-semibold">This photo may be hard to read:</p>
          <ul className="list-disc pl-5">{pending.hints.map((h, i) => <li key={i}>{h}</li>)}</ul>
          <p className="text-sm text-(--muted)">These are rough hints. You can still scan it, or choose a better photo.</p></div>
          : <p role="status">No obvious problems found. The scan will tell you what it can read.</p>}
        <span className="flex gap-4"><button className="btn" disabled={busy} onClick={() => pick(pending.file, pending.add)}>Check this photo</button>
          <button className="link" disabled={busy} onClick={() => { URL.revokeObjectURL(pending.url); setPending(null); }}>Choose a different photo</button></span>
      </div>}
      <p role="status">{msg}</p>
      {last && <div className="space-y-3 rounded-md border border-(--line) bg-(--panel) p-4">
        {help?.urgent_medical && <p role="alert" className="font-semibold text-(--bad)">{help.advice[0]}</p>}
        <h2 className="text-lg font-semibold">{headline === "warning_signs" ? "⚠ " : ""}{VERDICT[headline!]}</h2>
        {scans.map((s, n) => <div key={n}>
          {scans.length > 1 && <p className="font-semibold">Photo {n + 1}</p>}
          {s.url && <img src={s.url} alt={`The pack shown in check ${n + 1}`} className="mb-2 max-h-40 rounded border border-(--line)" />}
          <ul className="list-disc pl-5">{s.result.findings.map((f, i) => <li key={i}>{f.level === "warning" ? "Warning: " : ""}{f.text}</li>)}</ul>
          <details><summary className="link">What the app read from photo {n + 1}</summary>
            <p className="text-sm text-(--muted)">Time taken: {((s.totalMs ?? 0) / 1000).toFixed(1)} s in total, of which {((s.readMs ?? 0) / 1000).toFixed(1)} s reading the photo.</p>
            <p>Printed text: batch {s.read.batch ?? "not found"}, expiry {s.read.expiry ?? "not found"}.</p>
            <p>QR or barcode: {s.fromCode ? `batch ${s.fromCode.batch ?? "none"}, expiry ${s.fromCode.expiry ?? "none"}` : s.codes[0] ? "found, but not in a format this app understands" : "none found"}.</p>
            <pre className="whitespace-pre-wrap text-sm">{s.ocrText || "No text found."}</pre></details>
        </div>)}
        <p>{last.result.advice}</p>
        <details open={headline === "warning_signs"} className="rounded-md border border-(--line) p-3">
          <summary className="link">Not happy with this result? Get help from a doctor or pharmacist</summary>
          <ul className="mt-2 space-y-3">{HELP_OPTIONS.map((o) => <li key={o.title}>
            <strong className={o.urgent ? "text-(--bad)" : ""}>{o.title}</strong>
            <span className="block text-(--muted)">{o.text}</span>
            {o.link && <a className="link" href={o.link.href} target="_blank" rel="noreferrer">{o.link.label}</a>}</li>)}</ul>
          <p className="mt-2 text-sm text-(--muted)">These links open other websites. MediGuard does not send them your photos or this result.</p>
        </details>
        {scans.length < 3 && <label className="block">Add another photo of the same medicine (optional)
          <input className="field" type="file" accept="image/*" disabled={busy} onChange={(e) => { choose(e.target.files?.[0], true); e.target.value = ""; }} /></label>}
        {!help && <div><button className="btn" disabled={busy} onClick={() => ask(1, [])}>What does this mean? Ask the AI</button>
          <p className="text-sm text-(--muted)">This sends the text read from your photos, not the photos themselves, to an AI service. The AI cannot tell whether a medicine is genuine and cannot lower a warning.</p></div>}
        {help && <div className="space-y-3 border-t border-(--line) pt-3">
          <h3 className="font-semibold">AI helper{help.ai ? "" : " (not available)"}</h3>
          {help.meaning.length > 0 && <><h4 className="font-semibold">What this means</h4>
            <ul className="list-disc pl-5">{help.meaning.map((m, k) => <li key={k}>{m}</li>)}</ul></>}
          {help.issues.length > 0 && <><h4 className="font-semibold">Problems found</h4>
            <ul className="list-disc pl-5">{help.issues.map((i, k) => <li key={k}><strong>{CATEGORY[i.category]}:</strong> {i.text}</li>)}</ul></>}
          <h4 className="font-semibold">What to do</h4>
          <ul className="list-disc pl-5">{(help.urgent_medical ? help.advice.slice(1) : help.advice).map((a, k) => <li key={k}>{a}</li>)}</ul>
          {help.questions.length > 0 && <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); ask(2, help.questions.map((q, i) => ({ q, a: answers[i] || "No answer" }))); }}>
            <p className="font-semibold">A few questions to understand this better (optional):</p>
            {help.questions.map((q, i) => <label key={i} className="block">{q}
              <input className="field" maxLength={300} value={answers[i] ?? ""} onChange={(e) => setAnswers(answers.map((x, j) => (j === i ? e.target.value : x)))} /></label>)}
            <button className="btn" disabled={busy}>Send answers</button></form>}
          <p className="text-sm text-(--muted)">AI can make mistakes. If in doubt, ask a pharmacist.</p>
        </div>}
      </div>}
    </section>
  );
}
