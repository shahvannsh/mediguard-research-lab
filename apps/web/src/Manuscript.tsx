import { apiUrl } from "./api";
import { useCallback, useEffect, useRef, useState } from "react";

const SECTIONS = ["Title", "Abstract", "Introduction", "Related work", "Methods", "Results", "Discussion", "Limitations", "Ethics", "Data availability"];

export function Manuscript({ project, token }: { project: string; token: string }) {
  const [text, setText] = useState<Record<string, string> | null>(null), [msg, setMsg] = useState("");
  const auth = useRef(token);
  auth.current = token; // token refreshes must not reload the editor over unsaved text
  const state = useRef({ text: {} as Record<string, string>, version: 0, edit: 0, saved: 0, conflict: false, queue: Promise.resolve() });
  const call = useCallback(async (path = "", init: RequestInit = {}) => {
    const r = await fetch(apiUrl(`/projects/${project}/manuscript${path}`), { ...init, headers: { authorization: `Bearer ${auth.current}` } });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }, [project]);
  const load = useCallback(() => call().then(({ sections, version }) => {
    const next = Object.fromEntries(SECTIONS.map((n) => [n, sections[n] ?? ""]));
    Object.assign(state.current, { text: next, version, edit: 0, saved: 0, conflict: false });
    setText(next); setMsg("");
  }, () => setMsg("The manuscript could not be loaded.")), [call]);
  useEffect(() => { load(); }, [load]);

  // Saves run one at a time, so a slow request cannot conflict with the next one.
  const save = useCallback(() => {
    const s = state.current;
    const run = s.queue.then(async () => {
      if (s.conflict) throw new Error("409");
      if (s.edit === s.saved) return;
      const edit = s.edit;
      try {
        s.version = (await call("", { method: "PUT", body: JSON.stringify({ version: s.version, sections: s.text }) })).version;
        s.saved = edit;
        setMsg(s.edit === edit ? "Saved." : "Unsaved changes.");
      } catch (e) {
        s.conflict = (e as Error).message === "409";
        setMsg(s.conflict ? "Not saved: a newer version exists. Copy your changes elsewhere, then reload." : "Not saved. Your text is still on this screen.");
        throw e;
      }
    });
    s.queue = run.catch(() => {});
    return run;
  }, [call]);

  useEffect(() => {
    if (!text) return;
    const timer = setTimeout(() => save().catch(() => {}), 2000);
    return () => clearTimeout(timer);
  }, [text, save]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (state.current.edit !== state.current.saved) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); save().catch(() => {}); };
  }, [save]);

  async function exportFile() {
    try {
      await save();
      const { markdown, unknown } = await call("/export");
      const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
      Object.assign(document.createElement("a"), { href: url, download: "manuscript.md" }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg(unknown.length ? `Exported with unverified citations: ${unknown.join(", ")}` : "Exported.");
    } catch { setMsg("Export failed. Your text is still on this screen."); }
  }

  return (
    <div className="w-full space-y-3">
      <h2 className="font-semibold">Manuscript</h2>
      <p className="text-sm text-(--muted)">Cite a saved paper as [@DOI]. Changes save automatically after a short pause. Wait for “Saved” before leaving.</p>
      {text && <>
        {SECTIONS.map((n) => <label key={n} className="block">{n}
          <textarea className="field" rows={n === "Title" ? 1 : 4} maxLength={20000} value={text[n]}
            onChange={(e) => { const next = { ...text, [n]: e.target.value }; state.current.text = next; state.current.edit++; setText(next); setMsg("Unsaved changes."); }} /></label>)}
        <span className="flex gap-4">
          <button className="btn" onClick={() => save().then(() => setMsg("Saved."), () => {})}>Save now</button>
          <button className="link" onClick={exportFile}>Save and export Markdown</button>
        </span>
      </>}
      <p role="status">{msg}{(!text || state.current.conflict) && msg && <button className="link" onClick={load}> Reload (discards unsaved text)</button>}</p>
    </div>
  );
}
