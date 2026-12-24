import { apiUrl } from "./api";
import { Manuscript } from "./Manuscript";
import { Experiments } from "./Experiments";
import { Saved } from "./Saved";
import { Files } from "./Files";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Project = { id: string; title: string };

export function Projects({ token }: { token: string }) {
  const [items, setItems] = useState<Project[] | null>(null), [error, setError] = useState("");
  const [open, setOpen] = useState("");
  const [title, setTitle] = useState(""), [confirm, setConfirm] = useState(""), [busy, setBusy] = useState(false);

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const r = await fetch(apiUrl(`/projects${path}`), { ...init, headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }, [token]);

  const load = useCallback(async () => {
    try { setItems(await api("")); setError(""); }
    catch { setError("Projects could not be loaded."); }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  async function run(action: () => Promise<unknown>, failure: string) {
    setBusy(true);
    try { await action(); await load(); } catch { setError(failure); }
    finally { setBusy(false); }
  }
  function create(e: FormEvent) {
    e.preventDefault();
    run(async () => { await api("", { method: "POST", body: JSON.stringify({ title }) }); setTitle(""); }, "The project was not created.");
  }

  return (
    <section className="mt-8 space-y-6">
      <h1>Your projects</h1>
      <form onSubmit={create} className="flex flex-wrap items-end gap-3">
        <label className="min-w-60 flex-1">Project title<input className="field" value={title} maxLength={200} required onChange={(e) => setTitle(e.target.value)} /></label>
        <button className="btn" disabled={busy || !title.trim()}>Create project</button>
      </form>
      {error && <p role="alert" className="text-(--bad)">{error} <button className="link" onClick={load}>Reload</button></p>}
      {!items ? !error && <p>Loading projects…</p>
        : items.length === 0 ? <p>No projects yet. Create one above; only you can see it.</p>
        : <ul className="divide-y divide-(--line) rounded-md border border-(--line) bg-(--panel)">
          {items.map((p) => <li key={p.id} className="flex flex-wrap justify-between gap-3 p-4">
            <button className="link break-all" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? "" : p.id)}>{p.title}</button>
            {confirm === p.id
              ? <span className="flex gap-4">
                  <button className="link text-(--bad)" disabled={busy} onClick={() => run(() => api(`/${p.id}`, { method: "DELETE" }), "The project was not deleted.")}>Delete permanently</button>
                  <button className="link" onClick={() => setConfirm("")}>Keep</button>
                </span>
              : <button className="link" onClick={() => setConfirm(p.id)}>Delete</button>}
            {open === p.id && <><Files project={p.id} token={token} /><Saved project={p.id} token={token} /><Experiments project={p.id} token={token} /><Manuscript project={p.id} token={token} /></>}
          </li>)}
        </ul>}
    </section>
  );
}
