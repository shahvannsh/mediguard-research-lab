import type { Hono } from "hono";
import { z } from "zod";
import type { WithUser } from "./app";

const name = z.string().trim().min(1).max(200), uuid = z.string().uuid();
const body = z.discriminatedUnion("status", [
  z.object({ status: z.literal("planned"), name }).strict(),
  z.object({ status: z.literal("reported"), name, fileId: uuid, codeVersion: z.string().trim().min(1).max(100),
    seed: z.number().int().safe(),
    metrics: z.record(z.string().min(1).max(50), z.number()).refine((m) => { const n = Object.keys(m).length; return n > 0 && n <= 20; }) }).strict(),
]);

export function experimentRoutes(app: Hono<{ Variables: { userId: string } }>, withUser: WithUser) {
  const missing = { error: "not found" };
  const owns = async (user: string, id: string) => uuid.safeParse(id).success &&
    (await withUser(user, (q) => q("select 1 from projects where id = $1", [id]))).rows.length > 0;

  app.get("/projects/:id/experiments", async (c) => {
    const user = c.get("userId"), id = c.req.param("id");
    if (!(await owns(user, id))) return c.json(missing, 404);
    return c.json((await withUser(user, (q) => q(
      "select id, name, status, dataset_sha256, code_version, seed, metrics, created_at from experiments where project_id = $1 order by created_at", [id]))).rows);
  });

  app.post("/projects/:id/experiments", async (c) => {
    const user = c.get("userId"), id = c.req.param("id");
    if (!(await owns(user, id))) return c.json(missing, 404);
    const parsed = body.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "reported results need a dataset, code version, seed and at least one numeric metric" }, 400);
    const e = parsed.data;
    let sha: string | null = null;
    if (e.status === "reported") {
      sha = (await withUser(user, (q) => q("select sha256 from files where id = $1 and project_id = $2", [e.fileId, id]))).rows[0]?.sha256 ?? null;
      if (!sha) return c.json({ error: "dataset file not found in this project" }, 400);
    }
    const r = await withUser(user, (q) => q(
      "insert into experiments (project_id, owner_id, name, status, dataset_sha256, code_version, seed, metrics) values ($1,$2,$3,$4,$5,$6,$7,$8::text::jsonb) returning id",
      [id, user, e.name, e.status, sha, e.status === "reported" ? e.codeVersion : null, e.status === "reported" ? e.seed : null,
        JSON.stringify(e.status === "reported" ? e.metrics : {})]));
    return c.json(r.rows[0], 201);
  });

  app.delete("/projects/:id/experiments/:exp", async (c) => {
    const id = c.req.param("id"), exp = c.req.param("exp");
    if (!uuid.safeParse(id).success || !uuid.safeParse(exp).success) return c.json(missing, 404);
    const r = await withUser(c.get("userId"), (q) => q("delete from experiments where id = $1 and project_id = $2 returning id", [exp, id]));
    return r.rows[0] ? c.json(r.rows[0]) : c.json(missing, 404);
  });
}
