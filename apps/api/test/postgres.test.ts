import { readFileSync, readdirSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { withUserFrom } from "../src/db";

const url = process.env.TEST_DATABASE_URL; // an EMPTY, disposable database
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";

describe.skipIf(!url)("real PostgreSQL adapter", () => {
  let sql: postgres.Sql;
  beforeAll(async () => {
    sql = postgres(url!, { max: 1, prepare: false });
    const dir = new URL("../../../db/migrations/", import.meta.url);
    for (const f of readdirSync(dir).sort()) await sql.unsafe(readFileSync(new URL(f, dir), "utf8"));
  });
  afterAll(() => sql?.end());

  test("isolates users and leaves no identity on the connection", async () => {
    const as = withUserFrom(sql);
    await as(A, (q) => q("insert into projects (owner_id,title) values ($1,'a')", [A]));
    expect((await as(A, (q) => q("select * from projects"))).rows).toHaveLength(1);
    expect((await as(B, (q) => q("select * from projects"))).rows).toEqual([]);
    // jsonb must arrive as an object, not a double-encoded string
    const { rows: [p] } = await as(A, (q) => q("select id from projects"));
    await as(A, (q) => q("insert into papers (project_id,owner_id,doi,record) values ($1,$2,'d',$3::text::jsonb)", [p.id, A, JSON.stringify({ n: 1 })]));
    expect((await as(A, (q) => q("select record from papers"))).rows[0].record).toEqual({ n: 1 });
    await as(A, (q) => q("insert into usage (owner_id, kind, n) values ($1,'scan',1)", [A]));
    const [r] = await sql`select current_user = session_user as reset, current_setting('app.user_id', true) as uid`;
    expect(r.reset).toBe(true);
    expect(r.uid || "").toBe("");
  });
});

const runtimeUrl = process.env.TEST_RUNTIME_URL; // the limited login from docs/HARDENING.md
describe.skipIf(!runtimeUrl)("limited runtime login", () => {
  test("works through app_user but cannot touch tables directly", async () => {
    const sql = postgres(runtimeUrl!, { max: 1, prepare: false });
    try {
      expect((await withUserFrom(sql)(A, (q) => q("select * from projects"))).rows.length).toBeGreaterThan(0);
      for (const t of ["projects", "audit_log", "usage"]) await expect(sql.unsafe(`select * from ${t}`)).rejects.toThrow(/permission denied/);
      await expect(sql.unsafe("create table x (a int)")).rejects.toThrow(/permission denied/);
    } finally { await sql.end(); }
  });
});

describe.skipIf(!url)("Supabase Data API roles", () => {
  test("anon and authenticated cannot read or call anything of ours", async () => {
    const sql = postgres(url!, { max: 1, prepare: false });
    try {
      const roles = (await sql`select rolname from pg_roles where rolname in ('anon', 'authenticated')`).map((r) => r.rolname as string);
      if (process.env.EXPECT_DATA_API_ROLES) expect(roles.sort()).toEqual(["anon", "authenticated"]);   // CI creates them, so this cannot pass by checking nothing
      for (const role of roles) {
        await sql.unsafe(`set role ${role}`);
        for (const t of ["projects", "files", "papers", "experiments", "manuscripts", "usage", "audit_log"])
          await expect(sql.unsafe(`select * from ${t}`)).rejects.toThrow(/permission denied/);
        await sql.unsafe("reset role");
      }
    } finally { await sql.end(); }
  });
});
