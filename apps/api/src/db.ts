import postgres from "postgres";
import type { WithUser } from "./app";

/** SET LOCAL and set_config(..., true) end with the transaction, so pooled connections keep no identity. */
export const withUserFrom = (sql: postgres.Sql): WithUser => (userId, fn) =>
  sql.begin(async (tx) => {
    await tx`set local role app_user`;
    await tx`select set_config('app.user_id', ${userId}, true)`;
    return fn(async (text, params = []) => ({ rows: [...(await tx.unsafe(text, params as any[]))] }));
  }) as any;
