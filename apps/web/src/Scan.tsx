import { useEffect, useRef, useState } from "react";
import { inspect } from "./photoCheck";

type Finding = { level: string; text: string };
type Scan = { url?: string; codes: string[]; read: { batch: string | null; expiry: string | null }; ocrText: string; result: { verdict: string; findings: Finding[]; advice: string } };
type Help = { issues: { category: string; text: string }[]; advice: string[]; questions: string[]; escalate: boolean; urgent_medical: boolean; ai: boolean };
const VERDICT: Record<string, string> = {
  warning_signs: "Warning signs found",
  no_warning_signs_found: "No warning signs found (this does not prove the medicine is genuine)",
  could_not_check: "Could not check this medicine",
};
const CATEGORY: Record<string, string> = { expiry: "Expiry", batch_or_code_mismatch: "Batch or code mismatch", alert_list_match: "Official alert match",
  unreadable_photo: "Photo problem", packaging_concern: "Packaging concern", possible_counterfeit_signs: "Possible counterfeit signs", other: "Other" };

/** Resizes and re-encodes in the browser: smaller upload, and photo metadata such as location is dropped. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error())), "image/jpeg", 0.9));
}

export function Scan({ token }: { token: string }) {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [scans, setScans] = useState<Scan[]>([]);
  const [help, setHelp] = useState<Help | null>(null), [answers, setAnswers] = useState<string[]>([]), [round, setRound] = useState(1);
  const auth = { authorization: `Bearer ${token}` };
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
      const r = await fetch("/api/scan", { method: "POST", headers: auth, body: await shrink(file) });
      if (!r.ok) throw new Error(r.status === 422 ? "That photo could not be read. Try a clearer, well-lit photo of the label." : r.status === 429 ? "Too many scans. Wait a minute and try again." : "");
      const scan = { ...(await r.json() as Scan), url: pending?.url };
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
      const r = await fetch("/api/assist", { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(r.status === 429 ? "Too many requests. Wait a minute." : r.status === 503 ? "AI help is not set up yet." : "AI help is unavailable right now. The checks above still apply.");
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
      <label className="block">Photo of the pack
        <input className="field" type="file" accept="image/*" capture="environment" disabled={busy} onChange={(e) => { choose(e.target.files?.[0], false); e.target.value = ""; }} /></label>
      <details open={!last} className="rounded-md border border-(--line) p-3">
        <summary className="link">Which photos work, and which do not</summary>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <div><h3 className="font-semibold">✔ Works well</h3>
            <ul className="list-disc pl-5"><li>Close-up, sharp and in focus</li><li>Bright, even light with no shadow across the print</li>
              <li>Batch number and expiry date clearly visible</li><li>The whole QR code or barcode inside the frame, flat on</li>
              <li>The pack held flat and straight, photographed from above</li><li>A photo you took yourself of the real pack</li></ul></div>
          <div><h3 className="font-semibold">✘ Does not work</h3>
            <ul className="list-disc pl-5"><li>Blurry, dark or tiny photos, or pictures saved from websites or catalogs</li>
              <li>Glare or reflections on shiny foil</li><li>Curved, crumpled or angled packs</li>
              <li>Only the brand name or a front view with no batch or expiry</li><li>Cropped or partly hidden codes</li>
              <li>A photo of another screen</li><li>Loose tablets with no strip or box: nothing printed can be read</li></ul></div>
        </div>
        <p className="mt-2 text-sm text-(--muted)">Even a good photo cannot prove a medicine is genuine. Reading text from photos can be wrong, so compare the results with the pack. Photos are checked and not saved.</p>
      </details>
      {pending && <div className="space-y-2 rounded-md border border-(--line) p-3">
        <img src={pending.url} alt="Preview of the photo you chose" className="max-h-72 rounded border border-(--line)" />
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
          {s.url && <img src={s.url} alt={`Photo ${n + 1} that was checked`} className="mb-2 max-h-40 rounded border border-(--line)" />}
          <ul className="list-disc pl-5">{s.result.findings.map((f, i) => <li key={i}>{f.level === "warning" ? "Warning: " : ""}{f.text}</li>)}</ul>
          <details><summary className="link">What the app read from photo {n + 1}</summary>
            <p>Batch: {s.read.batch ?? "not found"}. Expiry: {s.read.expiry ?? "not found"}. Code: {s.codes[0] ?? "none found"}.</p>
            <pre className="whitespace-pre-wrap text-sm">{s.ocrText || "No text found."}</pre></details>
        </div>)}
        <p>{last.result.advice}</p>
        {scans.length < 3 && <label className="block">Add another photo of the same medicine (optional)
          <input className="field" type="file" accept="image/*" disabled={busy} onChange={(e) => { choose(e.target.files?.[0], true); e.target.value = ""; }} /></label>}
        {!help && <div><button className="btn" disabled={busy} onClick={() => ask(1, [])}>Ask the AI helper to explain and advise</button>
          <p className="text-sm text-(--muted)">This sends the text read from your photos, not the photos themselves, to an AI service. The AI cannot tell whether a medicine is genuine and cannot lower a warning.</p></div>}
        {help && <div className="space-y-3 border-t border-(--line) pt-3">
          <h3 className="font-semibold">AI helper{help.ai ? "" : " (not available)"}</h3>
          {help.issues.map((i, k) => <p key={k}><strong>{CATEGORY[i.category]}:</strong> {i.text}</p>)}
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
