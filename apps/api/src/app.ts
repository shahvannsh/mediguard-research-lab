import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { verifyToken } from "./auth";
import { mcpRoutes } from "./mcp";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { manuscriptRoutes } from "./manuscript";
import { experimentRoutes } from "./experiments";
import { accountRoutes, type DeleteUser } from "./account";
import { paperRoutes } from "./papers";
import { search, type SearchConfig } from "./search";
import { fileRoutes, objectKey, MAX_FILE, type Store, type Engine } from "./files";

export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
/** Runs fn in one transaction, as role app_user, scoped to userId. */
export type WithUser = <T>(userId: string, fn: (q: Query) => Promise<T>) => Promise<T>;
export type Deps = { key: JWTVerifyGetKey; issuer: string; withUser: WithUser; store: Store; engine?: Engine; scan?: (photo: ArrayBuffer, mode: "auto" | "offline") => Promise<Response>; assist?: (body: string) => Promise<Response>; alertSummary?: () => Promise<Response>; engineGet?: (path: string) => Promise<Response>; publicUrl?: string; researchEnabled?: boolean; allowedOrigin?: string; limits?: Partial<Record<"scan" | "assist" | "search", number>>; deleteUser?: DeleteUser; search?: SearchConfig; allow: (userId: string) => Promise<boolean> };

const uuid = z.string().uuid();
const newProject = z.object({ title: z.string().trim().min(1).max(200) }).strict();

export function createApp({ key, issuer, withUser, allow, store, engine, search: searchConfig = {}, deleteUser, scan, assist, limits, alertSummary, engineGet, publicUrl, researchEnabled = true, allowedOrigin }: Deps) {
  const app = new Hono<{ Variables: { userId: string } }>();
  app.use("*", secureHeaders());
  // Only the one web address you name may call the API from a browser. With none set, no cross-site browser access is allowed.
  app.use("*", cors({ origin: (o) => (allowedOrigin && o === allowedOrigin ? o : ""), allowHeaders: ["authorization", "content-type"], allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"], maxAge: 600 }));
  app.use("*", async (c, next) => { await next(); c.header("cache-control", "no-store"); });
  app.onError((err, c) => err instanceof HTTPException ? err.getResponse() : err.message.includes("quota_exceeded")
    ? c.json({ error: "You have reached a limit for your account. Delete something to free space." }, 409)
    : (console.error(err.message), c.json({ error: "server error" }, 500)));

  const LIMITS = { scan: 30, assist: 20, search: 100, ...limits };
  /** Counts one use in the database and says whether the user is still under today's cap. */
  const spend = async (userId: string, kind: keyof typeof LIMITS) =>
    (await withUser(userId, (q) => q(
      "insert into usage (owner_id, kind, n) values ($1, $2, 1) on conflict (owner_id, day, kind) do update set n = usage.n + 1 returning n",
      [userId, kind]))).rows[0].n <= LIMITS[kind];

  // Research tools (projects, files, papers, manuscript, literature search) can be switched off for a public launch.
  for (const path of ["/projects", "/projects/*", "/search"]) app.use(path, async (c, next) => { if (!researchEnabled) return c.json({ error: "not found" }, 404); await next(); });
  mcpRoutes(app, { key, issuer, publicUrl, allow, engineGet });

  app.on(["GET", "POST", "PUT", "PATCH", "DELETE"], ["/projects", "/projects/*", "/search", "/scan", "/assist", "/dashboard", "/data/*", "/account", "/account/*"], async (c, next) => {
    const token = c.req.header("authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return c.json({ error: "unauthorized" }, 401);
    const who = await verifyToken(token, key, issuer);
    if (!who) return c.json({ error: "unauthorized" }, 401);
    // Tokens issued to a connected AI app are for the /mcp endpoint only: they must never reach a user's own data.
    if (who.clientId) return c.json({ error: "forbidden" }, 403);
    c.set("userId", who.userId);
    if (!(await allow(c.get("userId")))) return c.json({ error: "too many requests" }, 429, { "retry-after": "60" });
    await next();
  });

  const small = bodyLimit({ maxSize: 16 * 1024 }), photo = bodyLimit({ maxSize: 8 * 1024 * 1024 }), json64 = bodyLimit({ maxSize: 64 * 1024 }), large = bodyLimit({ maxSize: MAX_FILE });
  app.use("*", (c, next) => /\/manuscript$/.test(c.req.path) ? next() : c.req.path === "/scan" ? photo(c, next) : c.req.path === "/assist" ? json64(c, next) : (/^\/projects\/[^/]+\/files$/.test(c.req.path) ? large : small)(c, next));
  fileRoutes(app, withUser, store, engine);
  paperRoutes(app, withUser, searchConfig);
  experimentRoutes(app, withUser);
  manuscriptRoutes(app, withUser);
  accountRoutes(app, withUser, store, deleteUser);

  app.post("/scan", async (c) => {
    // Scans are CPU-heavy, so they have their own rate-limit key.
    if (!(await allow(`scan:${c.get("userId")}`))) return c.json({ error: "too many requests" }, 429);
    if (!scan) return c.json({ error: "photo scanning is not configured" }, 503);
    // "offline" asks the checker not to contact any outside service for this scan
    const mode = z.enum(["auto", "offline"]).safeParse(c.req.query("mode") ?? "auto");
    if (!mode.success) return c.json({ error: "invalid mode" }, 400);
    // Read the whole photo first (the size limit is 8 MB). Passing the live request stream on would leave it half-read
    // if the checker is unreachable, and that crashed the request instead of giving a clean error.
    const photo = await c.req.arrayBuffer();
    if (photo.byteLength === 0) return c.json({ error: "no photo" }, 400);
    // The daily count and the photo reading run side by side to save a database round trip of waiting.
    const [allowed, r] = await Promise.all([spend(c.get("userId"), "scan"), scan(photo, mode.data).catch(() => null)]);
    if (!allowed) return c.json({ error: "too many requests" }, 429);
    if (r?.status === 503) return c.json({ error: "busy" }, 503);
    if (!r || (!r.ok && r.status !== 422)) return c.json({ error: "photo scanning is unavailable" }, 502);
    return c.json(await r.json() as object, r.ok ? 200 : 422);
  });

  app.post("/assist", async (c) => {
    if (!(await allow(`assist:${c.get("userId")}`)) || !(await spend(c.get("userId"), "assist"))) return c.json({ error: "too many requests" }, 429);
    if (!assist) return c.json({ error: "AI help is not configured" }, 503);
    const r = await assist(await c.req.text()).catch(() => null);
    if (r?.status === 503) return c.json({ error: "busy" }, 503);
    if (!r || (!r.ok && r.status !== 422)) return c.json({ error: "AI help is unavailable" }, 502);
    return c.json(await r.json() as object, r.ok ? 200 : 422);
  });

  app.get("/dashboard", async (c) => {
    const user = c.get("userId");
    const rows = (await withUser(user, (q) => q("select kind, n from usage where day = current_date"))).rows;
    const usage = Object.fromEntries(Object.keys(LIMITS).map((k) => [k, { used: rows.find((r) => r.kind === k)?.n ?? 0, limit: LIMITS[k as keyof typeof LIMITS] }]));
    const alerts = await alertSummary?.().then((r) => (r.ok ? r.json() : null)).catch(() => null) ?? null;
    return c.json({ usage, alerts });
  });

  // The data the checker compares against, open to signed-in users so they can see what it is working with.
  const dataQuery = z.object({
    q: z.string().trim().max(100).default(""), kind: z.enum(["", "nsq", "spurious"]).default(""),
    authority: z.enum(["", "CDSCO", "WHO", "DEMO"]).default(""), month: z.string().regex(/^(20\d\d-(0[1-9]|1[0-2]))?$/).default(""),
    page: z.coerce.number().int().min(1).max(40).default(1),
  });
  const fromEngine = async (c: Context, path: string) => {
    if (!(await allow(`data:${c.get("userId")}`))) return c.json({ error: "too many requests" }, 429);
    const r = await engineGet?.(path).catch(() => null);
    return r?.ok ? c.json(await r.json() as object) : c.json({ error: "the data is unavailable right now" }, 502);
  };
  app.get("/data/summary", (c) => fromEngine(c, "/alerts/summary"));
  app.get("/data/search", async (c) => {
    const p = dataQuery.safeParse(c.req.query());
    return p.success ? fromEngine(c, `/alerts/search?${new URLSearchParams({ ...p.data, page: String(p.data.page) })}`) : c.json({ error: "invalid search" }, 400);
  });

  app.get("/search", async (c) => {
    const q = z.string().trim().min(3).max(300).safeParse(c.req.query("q"));
    if (!q.success) return c.json({ error: "invalid query" }, 400);
    if (!(await spend(c.get("userId"), "search"))) return c.json({ error: "daily search limit reached" }, 429);
    return c.json(await search(q.data, searchConfig));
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
