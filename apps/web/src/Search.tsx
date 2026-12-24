import { apiUrl } from "./api";
import { SaveButton } from "./SaveButton";
import { useState, type FormEvent } from "react";

type Paper = { title: string; authors: string[]; year: number | null; venue: string | null; doi: string | null; sources: string[]; retrievedAt: string };
const tex = (s: string) => s.replace(/[\\{}]/g, "").replace(/([&%$#_])/g, "\\$1").replace(/[~^]/g, " ");
const bibtex = (p: Paper, i: number) => `@misc{ref${i + 1},\n${Object.entries({ title: p.title, author: p.authors.map(tex).join(" and "), year: p.year, howpublished: p.venue, doi: p.doi })
  .filter(([, v]) => v).map(([k, v]) => `  ${k} = {${k === "author" || k === "doi" ? v : tex(String(v))}}`).join(",\n")}\n}`;

export function Search({ token }: { token: string }) {
  const [q, setQ] = useState(""), [msg, setMsg] = useState(""), [papers, setPapers] = useState<Paper[]>([]), [copied, setCopied] = useState(-1);
  async function submit(e: FormEvent) {
    e.preventDefault(); setMsg("Searching…"); setPapers([]); setCopied(-1);
    try {
      const r = await fetch(apiUrl(`/search?q=${encodeURIComponent(q)}`), { headers: { authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error();
      const data = await r.json() as { papers: Paper[]; failed: string[] };
      setPapers(data.papers);
      setMsg([data.failed.length ? `Unavailable: ${data.failed.join(", ")}.` : "", data.papers.length ? `${data.papers.length} results.` : "No results."].join(" "));
    } catch { setMsg("Search failed. Try again."); }
  }
  return (
    <section className="mt-8 space-y-4">
      <h1>Literature search</h1>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <label className="min-w-60 flex-1">Keywords<input className="field" value={q} onChange={(e) => setQ(e.target.value)} minLength={3} maxLength={300} required /></label>
        <button className="btn">Search papers</button>
      </form>
      <p role="status">{msg}</p>
      <ul className="space-y-4">{papers.map((p, i) => <li key={i}>
        <strong>{p.title}</strong>
        <p>{p.authors.join(", ") || "Authors unavailable"}. {p.venue ?? "Venue unavailable"}, {p.year ?? "year unavailable"}.</p>
        <p className="text-sm text-(--muted)">From {p.sources.join(" and ")}, retrieved {new Date(p.retrievedAt).toLocaleString()}</p>
        <p className="flex gap-4">
          {p.doi && <a className="link break-all" href={`https://doi.org/${encodeURI(p.doi)}`} target="_blank" rel="noreferrer">{p.doi}</a>}
          <button className="link" onClick={() => navigator.clipboard.writeText(bibtex(p, i)).then(() => setCopied(i), () => setMsg("Copy failed."))}>{copied === i ? "Copied" : "Copy BibTeX"}</button>
        </p>
        {p.doi && <SaveButton doi={p.doi} token={token} />}
      </li>)}</ul>
    </section>
  );
}
