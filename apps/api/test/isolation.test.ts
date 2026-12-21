import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { SignJWT, generateKeyPair } from "jose";
import { beforeAll, expect, test } from "vitest";
import { createApp, type WithUser } from "../src/app";

const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222", C = "33333333-3333-4333-8333-333333333333";
const issuer = "https://test.invalid/auth/v1";
const deleted: string[] = [];
const objects = new Map<string, Uint8Array>();
let tokenC = "", limited = false, audit: () => Promise<any[]>, app: ReturnType<typeof createApp>, withUser: WithUser, a: string, b: string, expired: string, forged: string;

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
  tokenC = await sign(C);
  app = createApp({ key: async () => keys.publicKey, issuer, withUser, limits: { search: 2, scan: 1 }, alertSummary: async () => Response.json({ records: 3, latestMonth: "2026-01", byAuthority: { CDSCO: 3 } }), scan: async (b) => { await new Response(b).arrayBuffer(); return Response.json({ stub: true }); }, assist: async (t) => Response.json({ echoed: t.length }), deleteUser: async (id) => { deleted.push(id); return true; }, search: { fetcher: (async (u: string) => u.includes("crossref") && u.includes("fixture")
    ? Response.json({ message: { title: ["Synthetic fixture"], DOI: "10.0000/fixture" } })
    : new Response("", { status: 404 })) as unknown as typeof fetch }, allow: async () => !limited, store: {
    put: async (k, d) => objects.set(k, d), delete: async (k) => objects.delete(k),
    get: async (k) => objects.has(k) ? { body: new Response(objects.get(k) as any).body! } : null } });
});

const call = (path: string, token?: string, method = "GET", body?: unknown) =>
  app.request(path, { method, headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body ? JSON.stringify(body) : undefined });

test("rejects missing, expired and forged tokens", async () => {
  for (const path of ["/projects", "/search?q=test", "/account/export", "/scan", "/assist", "/dashboard"])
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
  expect(await (await post(new Uint8Array(1000))).json()).toEqual({ stub: true });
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
