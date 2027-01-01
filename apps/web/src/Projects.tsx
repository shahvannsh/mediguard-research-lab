import { Banner } from "./components/Banner";
import { Button } from "./components/Button";
import { Card } from "./components/Card";
import { Field, Input } from "./components/Field";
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
    <Card className="space-y-5">
      <h1>Your projects</h1>
      <form onSubmit={create} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label="Project title" className="min-w-0 flex-1">
          {(id) => <Input id={id} value={title} maxLength={200} required onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <Button type="submit" disabled={busy || !title.trim()}>Create project</Button>
      </form>
      {error && (
        <Banner tone="danger" role="alert">
          {error} <Button variant="link" onClick={load}>Reload</Button>
        </Banner>
      )}
      {!items ? !error && <p className="text-(--muted)">Loading projects…</p>
        : items.length === 0 ? <p className="text-(--muted)">No projects yet. Create one above; only you can see it.</p>
        : <ul className="divide-y divide-(--line) rounded-xl border border-(--line) bg-(--panel)">
          {items.map((p) => <li key={p.id} className="flex flex-wrap justify-between gap-3 p-4">
            <Button variant="link" className="break-all" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? "" : p.id)}>{p.title}</Button>
            {confirm === p.id
              ? <span className="flex flex-wrap gap-3">
                  <Button variant="danger" disabled={busy} onClick={() => run(() => api(`/${p.id}`, { method: "DELETE" }), "The project was not deleted.")}>Delete permanently</Button>
                  <Button variant="secondary" onClick={() => setConfirm("")}>Keep</Button>
                </span>
              : <Button variant="link" onClick={() => setConfirm(p.id)}>Delete</Button>}
            {open === p.id && <><Files project={p.id} token={token} /><Saved project={p.id} token={token} /><Experiments project={p.id} token={token} /><Manuscript project={p.id} token={token} /></>}
          </li>)}
        </ul>}
    </Card>
  );
}
