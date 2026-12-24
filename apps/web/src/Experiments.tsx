import { apiUrl } from "./api";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Exp = { id: string; name: string; status: string; dataset_sha256: string | null; code_version: string | null; seed: string | null; metrics: Record<string, number> };

export function Experiments({ project, token }: { project: string; token: string }) {
  const [items, setItems] = useState<Exp[]>([]), [files, setFiles] = useState<{ id: string; name: string }[]>([]);
  const [status, setStatus] = useState("planned"), [msg, setMsg] = useState("");
  const call = useCallback(async (path: string, init: RequestInit = {}) => {
    const r = await fetch(apiUrl(`/projects/${project}${path}`), { ...init, headers: { authorization: `Bearer ${token}` } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "The request failed.");
    return data;
  }, [project, token]);
  const load = useCallback(async () => {
    try { setItems(await call("/experiments")); setFiles(await call("/files")); setMsg(""); }
    catch (e) { setMsg((e as Error).message); }
  }, [call]);
  useEffect(() => { load(); }, [load]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const body = status === "planned" ? { status, name: f.name }
      : { status, name: f.name, fileId: f.fileId, codeVersion: f.code, seed: Number(f.seed), metrics: { [f.metric]: Number(f.value) } };
    try { await call("/experiments", { method: "POST", body: JSON.stringify(body) }); form.reset(); setStatus("planned"); await load(); }
    catch (err) { setMsg((err as Error).message); }
  }
  const input = (name: string, label: string, type = "text") =>
    <label className="block">{label}<input className="field" name={name} type={type} step="any" required /></label>;

  return (
    <div className="w-full space-y-3">
      <h2 className="font-semibold">Experiments</h2>
      <p className="text-sm text-(--muted)">Reported values are entered by you. MediGuard has not run or verified them.</p>
      <ul>{items.map((x) => <li key={x.id}>
        <strong>{x.name}</strong>: {x.status}
        {x.status === "reported" && <span className="break-all"> · {Object.entries(x.metrics).map(([k, v]) => `${k} = ${v}`).join(", ")} · code {x.code_version} · seed {x.seed} · data {x.dataset_sha256?.slice(0, 12)}</span>}
        {" "}<button className="link" onClick={() => window.confirm("Delete this experiment record?") &&
          call(`/experiments/${x.id}`, { method: "DELETE" }).then(load, (e) => setMsg(e.message))}>Delete</button>
      </li>)}</ul>
      <form onSubmit={add} className="space-y-2">
        {input("name", "Experiment name")}
        <label className="block">Status<select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="planned">Planned (no results)</option><option value="reported">Reported results</option></select></label>
        {status === "reported" && <>
          <label className="block">Dataset file<select className="field" name="fileId" required defaultValue="">
            <option value="" disabled>Select a file</option>{files.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
          {input("code", "Code version (for example a Git commit)")}{input("seed", "Random seed", "number")}
          {input("metric", "Metric name")}{input("value", "Metric value", "number")}
        </>}
        <span className="flex gap-4"><button className="btn">Add experiment</button><button type="button" className="link" onClick={load}>Refresh</button></span>
        <p role="status">{msg}</p>
      </form>
    </div>
  );
}
