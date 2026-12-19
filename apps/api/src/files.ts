import type { Hono } from "hono";
import { z } from "zod";
import type { WithUser } from "./app";

export type Store = {
  put(key: string, data: Uint8Array): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream } | null>;
  delete(key: string): Promise<unknown>;
};
export const MAX_FILE = 5 * 1024 * 1024, MAX_FILES = 20;
export const objectKey = (project: string, file: string) => `projects/${project}/${file}`;
export type Engine = (kind: string, label: string, body: ReadableStream) => Promise<Response>;
const uuid = z.string().uuid();

/** Format sniffing only: this is not malware scanning, and it does not parse the file. */
export function looksValid(name: string, data: Uint8Array) {
  if (/\.csv$/i.test(name)) {
    try { return !new TextDecoder("utf-8", { fatal: true }).decode(data).includes("\0"); } catch { return false; }
  }
  if (!/\.xlsx$/i.test(name) || data[0] !== 0x50 || data[1] !== 0x4b || data[2] !== 3 || data[3] !== 4) return false;
  const text = new TextDecoder("latin1").decode(data);
  return text.includes("[Content_Types].xml") && text.includes("xl/workbook");
}

export function fileRoutes(app: Hono<{ Variables: { userId: string } }>, withUser: WithUser, store: Store, engine?: Engine) {
  const owns = async (user: string, id: string) => uuid.safeParse(id).success &&
    (await withUser(user, (q) => q("select 1 from projects where id = $1", [id]))).rows.length > 0;
  const find = async (user: string, project: string, file: string) =>
    uuid.safeParse(project).success && uuid.safeParse(file).success
      ? (await withUser(user, (q) => q("select id, name from files where id = $1 and project_id = $2", [file, project]))).rows[0]
      : undefined;
  const missing = { error: "not found" };

  app.get("/projects/:id/files", async (c) => {
    const user = c.get("userId"), id = c.req.param("id");
    if (!(await owns(user, id))) return c.json(missing, 404);
    return c.json((await withUser(user, (q) =>
      q("select id, name, size, sha256 from files where project_id = $1 order by created_at", [id]))).rows);
  });

  app.post("/projects/:id/files", async (c) => {
    const user = c.get("userId"), id = c.req.param("id");
    if (!(await owns(user, id))) return c.json(missing, 404);
    const name = c.req.query("name") ?? "";
    const data = new Uint8Array(await c.req.arrayBuffer());
    if (!name || name.length > 200 || /[\/\\\x00-\x1f]/.test(name) || !data.length || !looksValid(name, data))
      return c.json({ error: "only valid .csv (UTF-8) or .xlsx files are accepted" }, 400);
    const count = (await withUser(user, (q) => q("select count(*)::int as n from files where project_id = $1", [id]))).rows[0].n;
    if (count >= MAX_FILES) return c.json({ error: "file limit reached" }, 409);
    const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const fileId = crypto.randomUUID(), key = objectKey(id, fileId);
    await store.put(key, data);
    try {
      await withUser(user, (q) => q("insert into files (id, project_id, owner_id, name, size, sha256) values ($1,$2,$3,$4,$5,$6)",
        [fileId, id, user, name, data.length, sha]));
    } catch (e) { await store.delete(key); throw e; }
    return c.json({ id: fileId, name, size: data.length, sha256: sha }, 201);
  });

  app.get("/projects/:id/files/:file", async (c) => {
    const f = await find(c.get("userId"), c.req.param("id"), c.req.param("file"));
    const object = f && await store.get(objectKey(c.req.param("id"), f.id));
    if (!object) return c.json(missing, 404);
    return new Response(object.body, { headers: {
      "content-type": "application/octet-stream", "x-content-type-options": "nosniff", "cache-control": "no-store",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}` } });
  });

  app.post("/projects/:id/files/:file/audit", async (c) => {
    const f = await find(c.get("userId"), c.req.param("id"), c.req.param("file"));
    const object = f && await store.get(objectKey(c.req.param("id"), f.id));
    if (!object) return c.json(missing, 404);
    if (!engine) return c.json({ error: "dataset analysis is not configured" }, 503);
    const r = await engine(/\.xlsx$/i.test(f.name) ? "xlsx" : "csv", c.req.query("label") ?? "", object.body).catch(() => null);
    if (!r || (!r.ok && r.status !== 422)) return c.json({ error: "dataset analysis is unavailable" }, 502);
    return c.json(await r.json() as object, r.ok ? 200 : 422);
  });

  app.delete("/projects/:id/files/:file", async (c) => {
    const user = c.get("userId"), f = await find(user, c.req.param("id"), c.req.param("file"));
    if (!f) return c.json(missing, 404);
    await withUser(user, (q) => q("delete from files where id = $1", [f.id]));
    await store.delete(objectKey(c.req.param("id"), f.id));
    return c.json({ id: f.id });
  });
}
