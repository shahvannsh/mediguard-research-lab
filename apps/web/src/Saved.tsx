import { apiUrl } from "./api";
import { useCallback, useEffect, useState } from "react";

export function Saved({ project, token }: { project: string; token: string }) {
  const [items, setItems] = useState<{ doi: string; title: string; year: number | null }[]>([]), [msg, setMsg] = useState("Loading saved papers…");
  const call = useCallback(async (query = "", method = "GET") => {
    const r = await fetch(apiUrl(`/projects/${project}/papers${query}`), { method, headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error();
    return r.json();
  }, [project, token]);
  const load = useCallback(async () => {
    try { const list = await call(); setItems(list); setMsg(list.length ? "" : "No saved papers. Use literature search to add one."); }
    catch { setMsg("Saved papers could not be loaded."); }
  }, [call]);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="w-full">
      <h2 className="font-semibold">Saved papers</h2>
      <p role="status">{msg} <button className="link" onClick={load}>Refresh</button></p>
      <ul>{items.map((p) => <li key={p.doi} className="flex flex-wrap gap-4">
        <a className="link break-all" href={`https://doi.org/${encodeURI(p.doi)}`} target="_blank" rel="noreferrer">{p.title}</a>
        <span>{p.year ?? "year unavailable"}</span>
        <button className="link" onClick={() => window.confirm("Remove this paper from the project?") &&
          call(`?doi=${encodeURIComponent(p.doi)}`, "DELETE").then(load, () => setMsg("The paper was not removed."))}>Remove</button>
      </li>)}</ul>
    </div>
  );
}
