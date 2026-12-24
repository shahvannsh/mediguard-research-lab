import { apiUrl } from "./api";
import { useCallback, useEffect, useState } from "react";

type File_ = { id: string; name: string; size: number };
type Result = { file: string; columnNames: string[]; preview: unknown[][]; report?: {
  rows: number; missing: number; duplicates: number; classes: Record<string, number>; constant: string[];
  leaks: { column: string; via: string }[] } };

export function Files({ project, token }: { project: string; token: string }) {
  const [files, setFiles] = useState<File_[] | null>(null), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const r = await fetch(apiUrl(`/projects/${project}/files${path}`), { ...init, headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as any).error ?? (r.status === 413 ? "The file is over 5 MB." : "") );
    return r;
  }, [project, token]);
  const load = useCallback(async () => setFiles(await (await api("")).json()), [api]);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true); setMsg("");
    try { await action(); } catch (e) { setMsg((e as Error).message || "The request failed. Try again."); }
    finally { setBusy(false); }
  };
  useEffect(() => { run(load); }, [load]);

  const analyse = (f: File_, label = "") => run(async () =>
    setResult({ file: f.id, ...(await (await api(`/${f.id}/audit?label=${encodeURIComponent(label)}`, { method: "POST" })).json()) }));
  const download = (f: File_) => run(async () => {
    const url = URL.createObjectURL(await (await api(`/${f.id}`)).blob());
    Object.assign(document.createElement("a"), { href: url, download: f.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  return (
    <div className="w-full space-y-3">
      <label className="block">Upload a CSV or XLSX file (up to 5 MB)
        <input className="field" type="file" accept=".csv,.xlsx" disabled={busy} onChange={(e) => {
          const input = e.target, f = input.files?.[0];
          if (f) run(async () => { await api(`?name=${encodeURIComponent(f.name)}`, { method: "POST", body: f }); input.value = ""; await load(); });
        }} /></label>
      <p role="status">{busy ? "Working…" : msg}</p>
      {files?.length === 0 && <p>No files in this project yet.</p>}
      {files?.map((f) => <div key={f.id}>
        <div className="flex flex-wrap gap-4">
          <span className="break-all">{f.name}</span>
          <button className="link" disabled={busy} onClick={() => analyse(f)}>Preview</button>
          <button className="link" disabled={busy} onClick={() => download(f)}>Download</button>
          <button className="link" disabled={busy} onClick={() => window.confirm(`Delete ${f.name} permanently?`) &&
            run(async () => { await api(`/${f.id}`, { method: "DELETE" }); setResult(null); await load(); })}>Delete</button>
        </div>
        {result?.file === f.id && <div className="mt-2 space-y-2">
          <div className="overflow-x-auto"><table className="text-sm">
            <thead><tr>{result.columnNames.map((n) => <th key={n} className="border border-(--line) p-1">{n}</th>)}</tr></thead>
            <tbody>{result.preview.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j} className="border border-(--line) p-1">{String(v ?? "")}</td>)}</tr>)}</tbody>
          </table></div>
          <label className="block">Check for label leakage: choose the label column
            <select className="field" defaultValue="" disabled={busy} onChange={(e) => analyse(f, e.target.value)}>
              <option value="" disabled>Select a column</option>
              {result.columnNames.map((n) => <option key={n}>{n}</option>)}
            </select></label>
          {result.report && <div role="status">
            <p>{result.report.rows} rows, {result.report.missing} missing values, {result.report.duplicates} duplicate rows.</p>
            <p>Classes: {Object.entries(result.report.classes).map(([k, v]) => `${k}: ${v}`).join(", ")}</p>
            {result.report.constant.length > 0 && <p>Constant columns: {result.report.constant.join(", ")}</p>}
            <p className="text-(--bad)">{result.report.leaks.length ? `Possible label leakage: ${result.report.leaks.map((l) => l.column).join(", ")}` : ""}</p>
            <p>This check looks at one column at a time and can miss leaks, especially in numeric columns with many values. Small datasets can raise false alarms.</p>
          </div>}
        </div>}
      </div>)}
    </div>
  );
}
