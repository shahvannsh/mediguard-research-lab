import { apiUrl } from "./api";
import { useState } from "react";

export function SaveButton({ doi, token }: { doi: string; token: string }) {
  const [projects, setProjects] = useState<{ id: string; title: string }[] | null>(null), [msg, setMsg] = useState("");
  const headers = { authorization: `Bearer ${token}` };
  async function open() {
    const r = await fetch(apiUrl("/projects"), { headers }).catch(() => null);
    if (!r?.ok) return setMsg("Projects could not be loaded.");
    const list = await r.json();
    setProjects(list); setMsg(list.length ? "" : "Create a project first.");
  }
  async function save(id: string) {
    setMsg("Saving…");
    const r = await fetch(apiUrl(`/projects/${id}/papers`), { method: "POST", headers, body: JSON.stringify({ doi }) }).catch(() => null);
    setMsg(r?.ok ? "Saved." : r?.status === 422 ? "This DOI could not be confirmed, so it was not saved." : "The paper was not saved.");
  }
  return (
    <span className="flex flex-wrap gap-2">
      {projects?.length ? <select aria-label="Save to project" className="field !w-auto" defaultValue="" onChange={(e) => save(e.target.value)}>
        <option value="" disabled>Choose a project</option>
        {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
      </select> : <button className="link" onClick={open}>Save to project</button>}
      <span role="status">{msg}</span>
    </span>
  );
}
