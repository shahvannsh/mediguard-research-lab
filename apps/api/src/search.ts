export type Paper = { title: string; authors: string[]; year: number | null; venue: string | null; doi: string | null;
  sources: string[]; retrievedAt: string };
export type SearchConfig = { openAlexKey?: string; mailto?: string; fetcher?: typeof fetch };

const doi = (d: unknown) => typeof d === "string" ? d.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").toLowerCase() : null;
type Raw = Omit<Paper, "sources" | "retrievedAt">;

const providers: Record<string, { url(q: string, c: SearchConfig): string; parse(j: any): Raw[] }> = {
  OpenAlex: {
    url: (q, c) => `https://api.openalex.org/works?${new URLSearchParams({ search: q, per_page: "20", ...(c.openAlexKey && { api_key: c.openAlexKey }) })}`,
    parse: (j) => j.results.map((w: any) => ({ title: w.display_name, year: w.publication_year ?? null, doi: doi(w.doi),
      authors: (w.authorships ?? []).map((a: any) => a.author?.display_name).filter(Boolean),
      venue: w.primary_location?.source?.display_name ?? null })),
  },
  Crossref: {
    url: (q, c) => `https://api.crossref.org/works?${new URLSearchParams({ query: q, rows: "20", ...(c.mailto && { mailto: c.mailto }) })}`,
    parse: (j) => j.message.items.map((w: any) => ({ title: w.title?.[0], year: w.issued?.["date-parts"]?.[0]?.[0] ?? null, doi: doi(w.DOI),
      authors: (w.author ?? []).map((a: any) => a.name ?? [a.given, a.family].filter(Boolean).join(" ")).filter(Boolean),
      venue: w["container-title"]?.[0] ?? null })),
  },
};

export async function search(q: string, config: SearchConfig) {
  const papers = new Map<string, Paper>(), failed: string[] = [];
  const names = Object.keys(providers);
  const results = await Promise.allSettled(names.map(async (n) => {
    const r = await (config.fetcher ?? ((u, i) => fetch(u, i)) as typeof fetch)(providers[n].url(q, config), { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(String(r.status));
    return providers[n].parse(await r.json());
  }));
  results.forEach((res, i) => {
    if (res.status === "rejected") return void failed.push(names[i]);
    for (const p of res.value) {
      if (!p.title) continue;
      // Merge on DOI only: matching titles can be different publications.
      const key = p.doi ?? `${names[i]}:${papers.size}`;
      const seen = papers.get(key);
      if (seen) { if (!seen.sources.includes(names[i])) seen.sources.push(names[i]); }
      else papers.set(key, { ...p, sources: [names[i]], retrievedAt: new Date().toISOString() });
    }
  });
  return { papers: [...papers.values()], failed };
}

/** Re-fetches one record from a provider, so saved metadata never comes from the client. */
export async function lookup(id: string, config: SearchConfig): Promise<Paper | null> {
  const get = config.fetcher ?? (((u, i) => fetch(u, i)) as typeof fetch);
  const path = encodeURIComponent(id);
  const sources: [string, string, (j: any) => unknown][] = [
    ["Crossref", `https://api.crossref.org/works/${path}`, (j) => ({ message: { items: [j.message] } })],
    ["OpenAlex", `https://api.openalex.org/works/doi:${path}${config.openAlexKey ? `?api_key=${encodeURIComponent(config.openAlexKey)}` : ""}`, (j) => ({ results: [j] })],
  ];
  for (const [name, url, wrap] of sources) {
    try {
      const r = await get(url, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) continue;
      const p = providers[name].parse(wrap(await r.json()))[0];
      if (p?.title && p.doi === id) return { ...p, sources: [name], retrievedAt: new Date().toISOString() };
    } catch { /* try the next provider */ }
  }
  return null;
}
