import type { Hono } from "hono";
import { z } from "zod";
import type { WithUser } from "./app";
import { lookup, type SearchConfig } from "./search";

const doiSchema = z.string().trim().toLowerCase().regex(/^10\.\d{4,9}\/\S+$/).max(300);

export function paperRoutes(app: Hono<{ Variables: { userId: string } }>, withUser: WithUser, config: SearchConfig) {
  const owns = async (user: string, id: string) => z.string().uuid().safeParse(id).success &&
    (await withUser(user, (q) => q("select 1 from projects where id = $1", [id]))).rows.length > 0;
  const missing = { error: "not found" };

  app.get("/projects/:id/papers", async (c) => {
    const user = c.get("userId"), id = c.req.param("id");
    if (!(await owns(user, id))) return c.json(missing, 404);
    const r = await withUser(user, (q) => q("select record from papers where project_id = $1 order by created_at", [id]));
    return c.json(r.rows.map((x) => x.record));
  });

  app.post("/projects/:id/papers", async (c) => {
    const user = c.get("userId"), id = c.req.param("id");
    if (!(await owns(user, id))) return c.json(missing, 404);
    const doi = doiSchema.safeParse(((await c.req.json().catch(() => null)) as any)?.doi);
    if (!doi.success) return c.json({ error: "invalid DOI" }, 400);
    const record = await lookup(doi.data, config);
    if (!record) return c.json({ error: "the DOI could not be confirmed with Crossref or OpenAlex" }, 422);
    // $3::text::jsonb stops the driver from JSON-encoding the string a second time.
    await withUser(user, (q) => q("insert into papers (project_id, owner_id, doi, record) values ($1,$2,$3,$4::text::jsonb) on conflict do nothing",
      [id, user, doi.data, JSON.stringify(record)]));
    return c.json(record, 201);
  });

  app.delete("/projects/:id/papers", async (c) => {
    const user = c.get("userId"), id = c.req.param("id"), doi = doiSchema.safeParse(c.req.query("doi"));
    if (!doi.success || !(await owns(user, id))) return c.json(missing, 404);
    const r = await withUser(user, (q) => q("delete from papers where project_id = $1 and doi = $2 returning doi", [id, doi.data]));
    return r.rows[0] ? c.json(r.rows[0]) : c.json(missing, 404);
  });
}
