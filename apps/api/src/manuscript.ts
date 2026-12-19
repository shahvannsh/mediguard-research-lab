import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { WithUser } from "./app";

export const SECTIONS = ["Title", "Abstract", "Introduction", "Related work", "Methods", "Results", "Discussion", "Limitations", "Ethics", "Data availability"] as const;
const schema = z.object(Object.fromEntries(SECTIONS.map((s) => [s, z.string().max(20_000)]))).strict();
type Paper = { doi: string; title: string; authors: string[]; year: number | null; venue: string | null };

/** Citations are written [@doi]. Only saved papers are numbered; others are marked, never invented. */
export function render(sections: Record<string, string>, papers: Paper[]) {
  const saved = new Map(papers.map((p) => [p.doi, p])), used: Paper[] = [], unknown: string[] = [];
  const cite = (text: string) => text.replace(/\[@([^\]\s]+)\]/g, (_, raw: string) => {
    const p = saved.get(raw.toLowerCase());
    if (!p) { unknown.push(raw); return `[UNVERIFIED CITATION: ${raw}]`; }
    if (!used.includes(p)) used.push(p);
    return `[${used.indexOf(p) + 1}]`;
  });
  const parts = SECTIONS.filter((s) => s !== "Title").map((s) => `## ${s}\n\n${cite(sections[s]?.trim() || "_Not yet written._")}`);
  const refs = used.map((p, i) => `${i + 1}. ${p.authors.join(", ") || "Authors unavailable"}. ${p.title}. ${p.venue ?? "Venue unavailable"} (${p.year ?? "year unavailable"}). https://doi.org/${p.doi}`);
  const markdown = [`# ${sections.Title?.trim() || "Untitled manuscript"}`, ...parts, "## References", refs.join("\n") || "_No citations._"].join("\n\n") + "\n";
  return { markdown, unknown };
}

export function manuscriptRoutes(app: Hono<{ Variables: { userId: string } }>, withUser: WithUser) {
  const missing = { error: "not found" };
  const owns = async (user: string, id: string) => z.string().uuid().safeParse(id).success &&
    (await withUser(user, (q) => q("select 1 from projects where id = $1", [id]))).rows.length > 0;
  const load = async (user: string, id: string): Promise<Record<string, string>> =>
    (await withUser(user, (q) => q("select sections from manuscripts where project_id = $1", [id]))).rows[0]?.sections ?? {};

  app.get("/projects/:id/manuscript", async (c) => {
    const user = c.get("userId"), id = c.req.param("id");
    if (!(await owns(user, id))) return c.json(missing, 404);
    const row = (await withUser(user, (q) => q("select sections, version from manuscripts where project_id = $1", [id]))).rows[0];
    return c.json(row ?? { sections: {}, version: 0 });
  });

  app.put("/projects/:id/manuscript", bodyLimit({ maxSize: 700_000 }), async (c) => {
    const user = c.get("userId"), id = c.req.param("id");
    if (!(await owns(user, id))) return c.json(missing, 404);
    const body = z.object({ version: z.number().int().min(0), sections: schema }).strict().safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "invalid manuscript" }, 400);
    const { version, sections } = body.data;
    // Writes only if the caller edited the latest version; both statements are atomic.
    const r = await withUser(user, (q) => version === 0
      ? q("insert into manuscripts (project_id, owner_id, sections) values ($1,$2,$3::text::jsonb) on conflict (project_id) do nothing returning version",
          [id, user, JSON.stringify(sections)])
      : q("update manuscripts set sections = $1::text::jsonb, version = version + 1, updated_at = now() where project_id = $2 and version = $3 returning version",
          [JSON.stringify(sections), id, version]));
    return r.rows[0] ? c.json(r.rows[0]) : c.json({ error: "a newer version exists" }, 409);
  });

  app.get("/projects/:id/manuscript/export", async (c) => {
    const user = c.get("userId"), id = c.req.param("id");
    if (!(await owns(user, id))) return c.json(missing, 404);
    const papers = (await withUser(user, (q) => q("select record from papers where project_id = $1", [id]))).rows.map((r) => r.record);
    return c.json(render(await load(user, id), papers));
  });
}
