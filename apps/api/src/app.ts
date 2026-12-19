import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { manuscriptRoutes } from "./manuscript";
import { experimentRoutes } from "./experiments";
import { accountRoutes, type DeleteUser } from "./account";
import { paperRoutes } from "./papers";
import { search, type SearchConfig } from "./search";
import { fileRoutes, objectKey, MAX_FILE, type Store, type Engine } from "./files";

export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
/** Runs fn in one transaction, as role app_user, scoped to userId. */
export type WithUser = <T>(userId: string, fn: (q: Query) => Promise<T>) => Promise<T>;
export type Deps = { key: JWTVerifyGetKey; issuer: string; withUser: WithUser; store: Store; engine?: Engine; scan?: (body: ReadableStream) => Promise<Response>; deleteUser?: DeleteUser; search?: SearchConfig; allow: (userId: string) => Promise<boolean> };

const uuid = z.string().uuid();
const newProject = z.object({ title: z.string().trim().min(1).max(200) }).strict();

export function createApp({ key, issuer, withUser, allow, store, engine, search: searchConfig = {}, deleteUser, scan }: Deps) {
  const app = new Hono<{ Variables: { userId: string } }>();

  app.on(["GET", "POST", "PUT", "PATCH", "DELETE"], ["/projects", "/projects/*", "/search", "/scan", "/account", "/account/*"], async (c, next) => {
    const token = c.req.header("authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return c.json({ error: "unauthorized" }, 401);
    try {
      const { payload } = await jwtVerify(token, key, {
        issuer, audience: "authenticated", algorithms: ["ES256", "RS256"],
        requiredClaims: ["exp", "sub"],
      });
      c.set("userId", uuid.parse(payload.sub));
    } catch {
      return c.json({ error: "unauthorized" }, 401);
    }
    if (!(await allow(c.get("userId")))) return c.json({ error: "too many requests" }, 429, { "retry-after": "60" });
    await next();
  });

  const small = bodyLimit({ maxSize: 16 * 1024 }), photo = bodyLimit({ maxSize: 8 * 1024 * 1024 }), large = bodyLimit({ maxSize: MAX_FILE });
  app.use("*", (c, next) => /\/manuscript$/.test(c.req.path) ? next() : c.req.path === "/scan" ? photo(c, next) : (/^\/projects\/[^/]+\/files$/.test(c.req.path) ? large : small)(c, next));
  fileRoutes(app, withUser, store, engine);
  paperRoutes(app, withUser, searchConfig);
  experimentRoutes(app, withUser);
  manuscriptRoutes(app, withUser);
  accountRoutes(app, withUser, store, deleteUser);

  app.post("/scan", async (c) => {
    // Scans are CPU-heavy, so they have their own rate-limit key.
    if (!(await allow(`scan:${c.get("userId")}`))) return c.json({ error: "too many requests" }, 429);
    if (!scan || !c.req.raw.body) return c.json({ error: "photo scanning is not configured" }, 503);
    const r = await scan(c.req.raw.body).catch(() => null);
    if (!r || (!r.ok && r.status !== 422)) return c.json({ error: "photo scanning is unavailable" }, 502);
    return c.json(await r.json() as object, r.ok ? 200 : 422);
  });

  app.get("/search", async (c) => {
    const q = z.string().trim().min(3).max(300).safeParse(c.req.query("q"));
    return q.success ? c.json(await search(q.data, searchConfig)) : c.json({ error: "invalid query" }, 400);
  });

  app.get("/projects", async (c) => {
    const r = await withUser(c.get("userId"), (q) =>
      q("select id, title, created_at from projects order by created_at desc limit 100"));
    return c.json(r.rows);
  });

  app.post("/projects", async (c) => {
    const body = newProject.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "invalid request" }, 400);
    const userId = c.get("userId");
    const r = await withUser(userId, (q) =>
      q("insert into projects (owner_id, title) values ($1, $2) returning id, title", [userId, body.data.title]));
    return c.json(r.rows[0], 201);
  });

  // Missing and not-yours both return 404, so ids cannot be probed.
  app.on(["GET", "DELETE"], "/projects/:id", async (c) => {
    const id = uuid.safeParse(c.req.param("id"));
    if (!id.success) return c.json({ error: "not found" }, 404);
    const sql = c.req.method === "GET"
      ? "select id, title from projects where id = $1"
      : "delete from projects where id = $1 returning id";
    let keys: string[] = [];
    const r = await withUser(c.get("userId"), async (q) => {
      if (c.req.method === "DELETE")
        keys = (await q("select id from files where project_id = $1", [id.data])).rows.map((f) => objectKey(id.data, f.id));
      return q(sql, [id.data]);
    });
    // If storage deletion fails here, objects are orphaned but unreachable through the API.
    if (r.rows[0]) await Promise.all(keys.map((k) => store.delete(k)));
    return r.rows[0] ? c.json(r.rows[0]) : c.json({ error: "not found" }, 404);
  });

  return app;
}
