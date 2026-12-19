import { useState } from "react";

type Result = { codes: string[]; read: { batch: string | null; expiry: string | null }; ocrText: string;
  result: { verdict: string; findings: { level: string; text: string }[]; advice: string } };
const VERDICT: Record<string, string> = {
  warning_signs: "Warning signs found",
  no_warning_signs_found: "No warning signs found (this does not prove the medicine is genuine)",
  could_not_check: "Could not check this medicine",
};

/** Resizes and re-encodes in the browser: smaller upload, and photo metadata such as location is dropped. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error())), "image/jpeg", 0.9));
}

export function Scan({ token }: { token: string }) {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [out, setOut] = useState<Result | null>(null);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true); setOut(null); setMsg("Reading the photo. This can take up to a minute…");
    try {
      const r = await fetch("/api/scan", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: await shrink(file) });
      if (!r.ok) throw new Error(r.status === 422 ? "That photo could not be read. Try a clearer, well-lit photo of the label." : r.status === 429 ? "Too many scans. Wait a minute and try again." : "");
      setOut(await r.json()); setMsg("");
    } catch (e) { setMsg((e as Error).message || "The scan failed. Try again."); }
    finally { setBusy(false); }
  }
  const r = out?.result;
  return (
    <section className="mt-8 space-y-4">
      <h1>Check a medicine</h1>
      <p>Photograph the strip or box so the batch number, expiry date and any QR code are sharp. Photos are checked and not saved.</p>
      <label className="block">Photo of the pack
        <input className="field" type="file" accept="image/*" capture="environment" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} /></label>
      <p role="status">{msg}</p>
      {out && r && <div className="space-y-3 rounded-md border border-(--line) bg-(--panel) p-4">
        <h2 className="text-lg font-semibold">{r.verdict === "warning_signs" ? "⚠ " : ""}{VERDICT[r.verdict]}</h2>
        <ul className="list-disc pl-5">{r.findings.map((f, i) => <li key={i}>{f.level === "warning" ? "Warning: " : ""}{f.text}</li>)}</ul>
        <p>{r.advice}</p>
        <details><summary className="link">What the app read from your photo</summary>
          <p>Batch: {out.read.batch ?? "not found"}. Expiry: {out.read.expiry ?? "not found"}. Code: {out.codes[0] ?? "none found"}.</p>
          <pre className="whitespace-pre-wrap text-sm">{out.ocrText || "No text found."}</pre></details>
        <p className="text-sm text-(--muted)">Reading text from photos is imperfect. If any value above is wrong, retake the photo.</p>
      </div>}
    </section>
  );
}
