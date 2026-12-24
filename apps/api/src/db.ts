import postgres from "postgres";
import type { WithUser } from "./app";

/** SET LOCAL and set_config(..., true) end with the transaction, so pooled connections keep no identity. */
export const withUserFrom = (sql: postgres.Sql): WithUser => (userId, fn) =>
  sql.begin(async (tx) => {
    // One round trip instead of two. The id is checked first because this statement is built as text.
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) throw new Error("invalid user id");
    await tx.unsafe(`set local role app_user; select set_config('app.user_id', '${userId}', true)`);
    return fn(async (text, params = []) => ({ rows: [...(await tx.unsafe(text, params as any[]))] }));
  }) as any;
