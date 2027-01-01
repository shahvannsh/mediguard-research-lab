import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { SignJWT, generateKeyPair } from "jose";
import { beforeAll, expect, test } from "vitest";
import { createApp, type WithUser } from "../src/app";

const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222", C = "33333333-3333-4333-8333-333333333333";
const issuer = "https://test.invalid/auth/v1";
const deleted: string[] = [];
const objects = new Map<string, Uint8Array>();
let pubKey: CryptoKey, tokenClient = "", tokenC = "", limited = false, audit: () => Promise<any[]>, app: ReturnType<typeof createApp>, withUser: WithUser, a: string, b: string, expired: string, forged: string;

beforeAll(async () => {
  const db = new PGlite();
  await db.exec(readFileSync(new URL("../../../db/migrations/001_projects.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../db/migrations/003_audit_log.sql", import.meta.url), "utf8"));
  audit = async () => (await db.query("select actor_id, action from audit_log order by id")).rows;
  withUser = (userId, fn) => db.transaction(async (tx) => {
    await tx.exec("set local role app_user");
    await tx.query("select set_config('app.user_id', $1, true)", [userId]);
    return fn((sql, p) => tx.query(sql, p as any[]));
  });
  await db.exec(readFileSync(new URL("../../../db/migrations/004_files.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../db/migrations/005_papers.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../db/migrations/006_experiments.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../db/migrations/007_manuscripts.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../db/migrations/008_manuscript_version.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../db/migrations/009_quotas.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../db/migrations/010_usage.sql", import.meta.url), "utf8"));
  const keys = await generateKeyPair("ES256"), other = await generateKeyPair("ES256");
  const sign = (sub: string, key = keys.privateKey, exp = "5m") =>
    new SignJWT().setProtectedHeader({ alg: "ES256" }).setSubject(sub).setIssuer(issuer)
      .setAudience("authenticated").setExpirationTime(exp).sign(key);
  [a, b, expired, forged] = await Promise.all([sign(A), sign(B), sign(A, keys.privateKey, "-1m"), sign(A, other.privateKey)]);
  pubKey = keys.publicKey as CryptoKey;
  tokenC = await sign(C);
  tokenClient = await new SignJWT({ client_id: "11111111-aaaa-4aaa-8aaa-111111111111" }).setProtectedHeader({ alg: "ES256" }).setSubject(A)
    .setIssuer(issuer).setAudience("authenticated").setExpirationTime("5m").sign(keys.privateKey);
  app = createApp({ key: async () => keys.publicKey, issuer, withUser, limits: { search: 2, scan: 1 }, engineGet: async (path) => path.startsWith("/alerts/check") ? Response.json({ hit: true, findings: [{ level: "warning", text: "This batch matches a fixture alert." }], records: 3, latestMonth: "2026-01" }) : Response.json({ path }), alertSummary: async () => Response.json({ records: 3, latestMonth: "2026-01", byAuthority: { CDSCO: 3 } }), scan: async (b, mode) => { expect(b).toBeInstanceOf(ArrayBuffer); return Response.json({ stub: true, mode }); }, assist: async (t) => Response.json({ echoed: t.length }), deleteUser: async (id) => { deleted.push(id); return true; }, search: { fetcher: (async (u: string) => u.includes("crossref") && u.includes("fixture")
    ? Response.json({ message: { title: ["Synthetic fixture"], DOI: "10.0000/fixture" } })
    : new Response("", { status: 404 })) as unknown as typeof fetch }, allow: async () => !limited, store: {
    put: async (k, d) => objects.set(k, d), delete: async (k) => objects.delete(k),
    get: async (k) => objects.has(k) ? { body: new Response(objects.get(k) as any).body! } : null } });
});

const call = (path: string, token?: string, method = "GET", body?: unknown) =>
  app.request(path, { method, headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body ? JSON.stringify(body) : undefined });

test("rejects missing, expired and forged tokens", async () => {
  for (const path of ["/projects", "/search?q=test", "/account/export", "/scan", "/assist", "/dashboard", "/data/summary", "/data/search"])
    for (const t of [undefined, expired, forged, "junk"]) expect((await call(path, t)).status).toBe(401);
});

test("user B cannot list, read or delete user A's project", async () => {
  const { id } = await (await call("/projects", a, "POST", { title: "private" })).json() as { id: string };
  expect(await (await call("/projects", b)).json()).toEqual([]);
  expect((await call(`/projects/${id}`, b)).status).toBe(404);
  expect((await call(`/projects/${id}`, b, "DELETE")).status).toBe(404);
  expect((await call(`/projects/${id}`, a)).status).toBe(200);
});

test("client cannot choose the owner", async () => {
  expect((await call("/projects", b, "POST", { title: "x", owner_id: A })).status).toBe(400);
});

test("database itself blocks cross-tenant access", async () => {
  expect((await withUser(B, (q) => q("select * from projects"))).rows).toEqual([]);
  await expect(withUser(B, (q) => q("insert into projects (owner_id,title) values ($1,'x')", [A])))
    .rejects.toThrow(/row-level security/);
});

test("returns 429 when over the limit", async () => {
  limited = true;
  try { expect((await call("/projects", a)).status).toBe(429); } finally { limited = false; }
});

test("audit log records actors and is closed to API users", async () => {
  const { id } = await (await call("/projects", b, "POST", { title: "t" })).json() as { id: string };
  await call(`/projects/${id}`, b, "DELETE");
  expect((await audit()).slice(-2)).toEqual([{ actor_id: B, action: "insert" }, { actor_id: B, action: "delete" }]);
  for (const sql of ["select * from audit_log", "delete from audit_log"])
    await expect(withUser(B, (q) => q(sql))).rejects.toThrow(/permission denied/);
});

test("files are validated, private, and removed with their project", async () => {
  const { id } = await (await call("/projects", a, "POST", { title: "f" })).json() as { id: string };
  const up = (token: string, name: string, body: string | Uint8Array) => app.request(
    `/projects/${id}/files?name=${name}`, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: body as any });
  expect((await up(a, "x.exe", "hi")).status).toBe(400);
  expect((await up(a, "x.xlsx", "not a zip")).status).toBe(400);
  expect((await up(a, "x.csv", new Uint8Array(5 * 1024 * 1024 + 1))).status).toBe(413);
  expect((await up(b, "x.csv", "a,b")).status).toBe(404);
  const { id: file } = await (await up(a, "d.csv", "a,b\n1,2")).json() as { id: string };
  const path = `/projects/${id}/files/${file}`;
  for (const p of [`/projects/${id}/files`, path]) expect((await call(p, b)).status).toBe(404);
  expect((await call(path, b, "DELETE")).status).toBe(404);
  await expect(withUser(B, (q) => q("insert into files (project_id,owner_id,name,size,sha256) values ($1,$2,'n',1,'x')", [id, B])))
    .rejects.toThrow(/row-level security/);
  expect((await call(`${path}/audit`, b, "POST")).status).toBe(404);
  expect((await call(`${path}/audit`, a, "POST")).status).toBe(503);
  expect(await (await call(path, a)).text()).toBe("a,b\n1,2");
  await call(`/projects/${id}`, a, "DELETE");
  expect(objects.size).toBe(0);
});

test("saved papers use provider metadata and stay private", async () => {
  const { id } = await (await call("/projects", a, "POST", { title: "p" })).json() as { id: string };
  const path = `/projects/${id}/papers`;
  expect((await call(path, a, "POST", { doi: "10.0000/unknown" })).status).toBe(422);
  expect((await call(path, a, "POST", { doi: "10.0000/FIXTURE", title: "forged" })).status).toBe(201);
  expect(await (await call(path, a)).json()).toMatchObject([{ title: "Synthetic fixture", sources: ["Crossref"] }]);
  expect((await call(path, b)).status).toBe(404);
  expect((await call(path, b, "POST", { doi: "10.0000/fixture" })).status).toBe(404);
  expect((await call(`${path}?doi=10.0000/fixture`, b, "DELETE")).status).toBe(404);
  expect((await withUser(B, (q) => q("select * from papers"))).rows).toEqual([]);
  expect((await call(`${path}?doi=10.0000/fixture`, a, "DELETE")).status).toBe(200);
});

test("export and deletion affect only the caller", async () => {
  await call("/projects", a, "POST", { title: "keep-a" });
  await call("/projects", b, "POST", { title: "gone-b" });
  const out = await (await call("/account/export", b)).text();
  expect(out).toContain("gone-b");
  expect(out).not.toContain("keep-a");
  expect((await call("/account", b, "DELETE")).status).toBe(400);
  expect((await call("/account?confirm=DELETE", b, "DELETE")).status).toBe(200);
  expect(deleted).toEqual([B]);
  expect(await (await call("/projects", b)).json()).toEqual([]);
  expect(await (await call("/projects", a)).text()).toContain("keep-a");
});

test("experiment results must be traceable and stay private", async () => {
  const { id } = await (await call("/projects", a, "POST", { title: "e" })).json() as { id: string };
  const path = `/projects/${id}/experiments`;
  const { id: fileId } = await (await app.request(`/projects/${id}/files?name=d.csv`,
    { method: "POST", headers: { authorization: `Bearer ${a}` }, body: "a,b" })).json() as { id: string };
  const full = { status: "reported", name: "run", fileId, codeVersion: "abc", seed: 1, metrics: { synthetic: 0.5 } };
  expect((await call(path, a, "POST", { status: "planned", name: "x", metrics: { f1: 1 } })).status).toBe(400);
  expect((await call(path, a, "POST", { ...full, seed: undefined })).status).toBe(400);
  expect((await call(path, a, "POST", full)).status).toBe(201);
  expect(await (await call(path, a)).json()).toMatchObject([{ status: "reported", metrics: { synthetic: 0.5 } }]);
  expect((await call(path, b)).status).toBe(404);
  expect((await call(path, b, "POST", full)).status).toBe(404);
  await expect(withUser(A, (q) => q("update experiments set name = 'changed'"))).rejects.toThrow(/permission denied/);
});

test("manuscripts are private and never invent citations", async () => {
  const { id } = await (await call("/projects", a, "POST", { title: "m" })).json() as { id: string };
  const path = `/projects/${id}/manuscript`;
  const names = ["Title", "Abstract", "Introduction", "Related work", "Methods", "Results", "Discussion", "Limitations", "Ethics", "Data availability"];
  const doc = Object.fromEntries(names.map((n) => [n, ""]));
  doc.Introduction = "x".repeat(18000) + " [@10.0000/FIXTURE] [@10.0000/missing]";
  await call(`/projects/${id}/papers`, a, "POST", { doi: "10.0000/fixture" });
  const put = (version: number) => call(path, a, "PUT", { version, sections: doc });
  expect(await (await put(0)).json()).toEqual({ version: 1 });
  expect(await (await put(1)).json()).toEqual({ version: 2 });
  expect((await put(1)).status).toBe(409); // stale tab
  expect((await put(0)).status).toBe(409);
  const out = await (await call(`${path}/export`, a)).json() as { markdown: string; unknown: string[] };
  expect(out.unknown).toEqual(["10.0000/missing"]);
  expect(out.markdown).toContain("[1] [UNVERIFIED CITATION: 10.0000/missing]");
  expect(out.markdown).toContain("https://doi.org/10.0000/fixture");
  expect((await call(path, b)).status).toBe(404);
  expect((await call(path, b, "PUT", { version: 2, sections: doc })).status).toBe(404);
  expect((await call(`${path}/export`, b)).status).toBe(404);
});

test("scan requires sign-in, accepts a photo body and rejects oversized ones", async () => {
  const post = (body: BodyInit) => app.request("/scan", { method: "POST", headers: { authorization: `Bearer ${a}` }, body });
  expect(await (await post(new Uint8Array(1000))).json()).toEqual({ stub: true, mode: "auto" });
  expect((await post(new Uint8Array(8 * 1024 * 1024 + 1))).status).toBe(413);
});

test("assist requires sign-in, forwards JSON and caps its size", async () => {
  const post = (body: string) => app.request("/assist", { method: "POST", headers: { authorization: `Bearer ${a}` }, body });
  expect(await (await post("{}")).json()).toEqual({ echoed: 2 });
  expect((await post("x".repeat(64 * 1024 + 1))).status).toBe(413);
});

test("quotas hold even for simultaneous requests, and are mapped to 409", async () => {
  const make = () => call("/projects", tokenC, "POST", { title: "q" });
  const results = await Promise.all(Array.from({ length: 25 }, make));
  expect(results.filter((r) => r.status === 201)).toHaveLength(20);
  expect(results.filter((r) => r.status === 409)).toHaveLength(5);
  expect((await withUser(C, (q) => q("select count(*)::int as n from projects"))).rows[0].n).toBe(20);
});

test("daily caps stop search and scan after the limit", async () => {
  const get = () => call("/search?q=testing", b);
  expect((await get()).status).not.toBe(429);
  expect((await get()).status).not.toBe(429);
  expect((await get()).status).toBe(429);
  const scan = () => app.request("/scan", { method: "POST", headers: { authorization: `Bearer ${b}` }, body: new Uint8Array(10) });
  expect((await scan()).status).toBe(200);
  expect((await scan()).status).toBe(429);
});

test("dashboard shows only the caller's usage plus alert-data coverage", async () => {
  const d = await (await call("/dashboard", tokenC)).json() as any;
  expect(d.usage.scan).toEqual({ used: 0, limit: 1 });
  expect(d.alerts).toEqual({ records: 3, latestMonth: "2026-01", byAuthority: { CDSCO: 3 } });
  const own = await (await call("/dashboard", b)).json() as any;
  expect(own.usage.search.used).toBe(3); // from the daily-cap test above: user B only
});

test("data pages need sign-in, validate filters and pass them on safely", async () => {
  expect(await (await call("/data/summary", a)).json()).toEqual({ path: "/alerts/summary" });
  const ok = await (await call("/data/search?q=ab%26x&kind=nsq&page=2", a)).json() as { path: string };
  expect(ok.path).toBe("/alerts/search?q=ab%26x&kind=nsq&authority=&month=&page=2");   // the search text is encoded, not trusted
  for (const bad of ["kind=oops", "page=99", "page=0", "month=2026-13", "authority=EVIL", `q=${"x".repeat(101)}`]) expect((await call(`/data/search?${bad}`, a)).status).toBe(400);
});

// ---- MCP server ----
const rpc = (token: string | undefined, body: object, path = "/mcp") => app.request(path, { method: "POST",
  headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
const list = { jsonrpc: "2.0", id: 1, method: "tools/list" };

test("MCP needs a token from a connected AI app, and tells the client where to sign in", async () => {
  const none = await rpc(undefined, list);
  expect(none.status).toBe(401);
  expect(none.headers.get("www-authenticate")).toContain("/.well-known/oauth-protected-resource");
  expect((await rpc(forged, list)).status).toBe(401);
  expect((await rpc(a, list)).status).toBe(403);                      // an ordinary web session is not accepted on /mcp
  const meta = await (await app.request("/.well-known/oauth-protected-resource")).json() as any;
  expect(meta.authorization_servers).toEqual([issuer]);
  expect(meta.resource.endsWith("/mcp")).toBe(true);
});

test("an AI app's token works on /mcp only, never on the user's own data", async () => {
  for (const path of ["/projects", "/dashboard", "/account/export", "/scan"]) expect((await call(path, tokenClient)).status).toBe(403);
});

test("MCP lists two read-only tools and answers with the safety wording", async () => {
  const tools = await (await rpc(tokenClient, list)).json() as any;
  expect(tools.result.tools.map((t: any) => t.name).sort()).toEqual(["check_batch", "search_official_alerts"]);
  expect(tools.result.tools.every((t: any) => t.annotations.readOnlyHint === true)).toBe(true);
  const ask = async (name: string, args: object) => ((await (await rpc(tokenClient, { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } })).json()) as any).result;
  const hit = await ask("check_batch", { product: "Zedrol", batch: "AB123" });
  expect(hit.content[0].text).toContain("cannot prove either");
  const bad = await ask("check_batch", { product: "Z", batch: "AB123" });      // too short: refused by the input rules
  expect(bad.isError).toBe(true);
});

test("research tools can be switched off", async () => {
  const off = createApp({ key: async () => (await generateKeyPair("ES256")).publicKey, issuer, withUser, allow: async () => true, store: { put: async () => 0, get: async () => null, delete: async () => 0 }, researchEnabled: false });
  expect((await off.request("/projects")).status).toBe(404);
  expect((await off.request("/search?q=abc")).status).toBe(404);
  expect((await off.request("/dashboard")).status).toBe(401);          // the checker itself is still there
});

test("cross-site browser access is allowed for one named origin only", async () => {
  const withOrigin = createApp({ key: async () => (await generateKeyPair("ES256")).publicKey, issuer, withUser, allow: async () => true,
    store: { put: async () => 0, get: async () => null, delete: async () => 0 }, allowedOrigin: "https://app.example.test" });
  const ask = (origin: string, app2 = withOrigin) => app2.request("/projects", { method: "OPTIONS", headers: { origin, "access-control-request-method": "GET", "access-control-request-headers": "authorization" } });
  expect((await ask("https://app.example.test")).headers.get("access-control-allow-origin")).toBe("https://app.example.test");
  expect((await ask("https://evil.example.test")).headers.get("access-control-allow-origin") ?? "").toBe("");
  expect((await ask("https://app.example.test", app)).headers.get("access-control-allow-origin") ?? "").toBe("");   // none configured: nobody
});

test("a checker that is down gives a clean 502, a busy one a clean 503, never a crash", async () => {
  const build = (scan: (b: ArrayBuffer) => Promise<Response>) => createApp({ key: async () => pubKey, issuer, withUser, allow: async () => true,
    store: { put: async () => 0, get: async () => null, delete: async () => 0 }, scan });
  const send = (app2: ReturnType<typeof createApp>) => app2.request("/scan", { method: "POST", headers: { authorization: `Bearer ${tokenC}` }, body: new Uint8Array(500) });
  const down = await send(build(async () => { throw new TypeError("proxy request failed, cannot connect to the specified address"); }));
  expect(down.status).toBe(502); expect(await down.json()).toEqual({ error: "photo scanning is unavailable" });
  const busy = await send(build(async () => new Response("busy", { status: 503 })));
  expect(busy.status).toBe(503); expect(await busy.json()).toEqual({ error: "busy" });
  const empty = await build(async () => Response.json({})).request("/scan", { method: "POST", headers: { authorization: `Bearer ${tokenC}` }, body: new Uint8Array(0) });
  expect(empty.status).toBe(400);
});

test("the offline choice is passed to the checker, and anything else is refused", async () => {
  const post = (query: string) => app.request(`/scan${query}`, { method: "POST", headers: { authorization: `Bearer ${tokenC}` }, body: new Uint8Array(50) });
  const lim = createApp({ key: async () => pubKey, issuer, withUser, allow: async () => true, store: { put: async () => 0, get: async () => null, delete: async () => 0 }, scan: async (_b, mode) => Response.json({ mode }) });
  const send = (q: string) => lim.request(`/scan${q}`, { method: "POST", headers: { authorization: `Bearer ${tokenC}` }, body: new Uint8Array(50) });
  expect(await (await send("?mode=offline")).json()).toEqual({ mode: "offline" });
  expect(await (await send("")).json()).toEqual({ mode: "auto" });
  expect((await send("?mode=everything")).status).toBe(400);
  void post;
});
