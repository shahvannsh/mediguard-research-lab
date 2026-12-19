import type { Hono } from "hono";
import type { WithUser } from "./app";
import { objectKey, type Store } from "./files";

/** Removes the sign-in account; resolves true only when it is gone. */
export type DeleteUser = (userId: string) => Promise<boolean>;

export function accountRoutes(app: Hono<{ Variables: { userId: string } }>, withUser: WithUser, store: Store, deleteUser?: DeleteUser) {
  // RLS limits every query here to the caller's own rows.
  app.get("/account/export", async (c) => {
    const data = await withUser(c.get("userId"), async (q) => ({
      projects: (await q("select id, title, created_at from projects order by created_at")).rows,
      files: (await q("select id, project_id, name, size, sha256, created_at from files order by created_at")).rows,
      papers: (await q("select project_id, record, created_at from papers order by created_at")).rows,
      experiments: (await q("select * from experiments order by created_at")).rows,
      manuscripts: (await q("select project_id, sections, updated_at from manuscripts")).rows,
    }));
    return c.json({ exportedAt: new Date().toISOString(), note: "File contents are not included; download them from each project.", ...data },
      200, { "content-disposition": 'attachment; filename="mediguard-export.json"', "cache-control": "no-store" });
  });

  app.delete("/account", async (c) => {
    if (c.req.query("confirm") !== "DELETE") return c.json({ error: "confirmation required" }, 400);
    if (!deleteUser) return c.json({ error: "account deletion is not configured; nothing was deleted" }, 503);
    const userId = c.get("userId");
    // Storage goes first: if it fails, the rows remain and the request can be retried.
    const files = await withUser(userId, (q) => q("select id, project_id from files"));
    await Promise.all(files.rows.map((f) => store.delete(objectKey(f.project_id, f.id))));
    await withUser(userId, (q) => q("delete from projects"));
    if (!(await deleteUser(userId).catch(() => false)))
      return c.json({ error: "your data was deleted, but the sign-in account was not; try again" }, 502);
    return c.json({ deleted: true });
  });
}
