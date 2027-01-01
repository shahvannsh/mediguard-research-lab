import postgres from "postgres";
import { createRemoteJWKSet } from "jose";
import { createApp } from "./app";
import { withUserFrom } from "./db";
import type { Store } from "./files";

type Env = { ALLOWED_ORIGIN?: string; PUBLIC_URL?: string; RESEARCH_TOOLS?: string; SUPABASE_SECRET_KEY?: string; OPENALEX_API_KEY?: string; CROSSREF_MAILTO?: string; ENGINE_URL?: string; ENGINE_SECRET?: string; FILES: Store; SUPABASE_URL: string; DATABASE_URL: string; API_LIMIT: { limit(o: { key: string }): Promise<{ success: boolean }> } };
let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil(p: Promise<unknown>): void; passThroughOnException(): void }) {
    if (!env.SUPABASE_URL || !env.DATABASE_URL || !env.API_LIMIT || !env.FILES) return Response.json({ error: "not configured" }, { status: 503 });
    const issuer = `${env.SUPABASE_URL.replace(/\/$/, "")}/auth/v1`;
    jwks ??= createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
    // One client per request: Workers cannot share sockets across requests.
    const sql = postgres(env.DATABASE_URL, { max: 1, prepare: false });
    try {
      return await createApp({ key: jwks, issuer, store: env.FILES,
        scan: env.ENGINE_URL && env.ENGINE_SECRET ? (photo, mode) =>
          fetch(`${env.ENGINE_URL}/scan?mode=${mode}`, { method: "POST", body: photo, headers: { "x-engine-secret": env.ENGINE_SECRET! }, signal: AbortSignal.timeout(60_000) }) : undefined,
        assist: env.ENGINE_URL && env.ENGINE_SECRET ? (body) =>
          fetch(`${env.ENGINE_URL}/assist`, { method: "POST", body, headers: { "x-engine-secret": env.ENGINE_SECRET!, "content-type": "application/json" }, signal: AbortSignal.timeout(130_000) }) : undefined,   // room for a slow local model (90 s), then Claude (30 s)
        alertSummary: env.ENGINE_URL && env.ENGINE_SECRET ? () =>
          fetch(`${env.ENGINE_URL}/alerts/summary`, { headers: { "x-engine-secret": env.ENGINE_SECRET! }, signal: AbortSignal.timeout(8000) }) : undefined,
        engineGet: env.ENGINE_URL && env.ENGINE_SECRET ? (path) =>
          fetch(`${env.ENGINE_URL}${path}`, { headers: { "x-engine-secret": env.ENGINE_SECRET! }, signal: AbortSignal.timeout(8000) }) : undefined,
        publicUrl: env.PUBLIC_URL, researchEnabled: env.RESEARCH_TOOLS === "1", allowedOrigin: env.ALLOWED_ORIGIN,
        deleteUser: env.SUPABASE_SECRET_KEY ? async (id) => {
          const r = await fetch(`${issuer}/admin/users/${id}`, { method: "DELETE", headers: { apikey: env.SUPABASE_SECRET_KEY! } });
          return r.ok || r.status === 404;
        } : undefined, search: { openAlexKey: env.OPENALEX_API_KEY, mailto: env.CROSSREF_MAILTO },
        engine: env.ENGINE_URL && env.ENGINE_SECRET ? (kind, label, body) =>
          fetch(`${env.ENGINE_URL}/audit?${new URLSearchParams({ kind, label })}`,
            { method: "POST", body, headers: { "x-engine-secret": env.ENGINE_SECRET! }, signal: AbortSignal.timeout(30_000) }) : undefined, withUser: withUserFrom(sql), allow: async (key) => (await env.API_LIMIT.limit({ key })).success }).fetch(request, env, ctx as any);
    } finally {
      ctx.waitUntil(sql.end({ timeout: 5 }));
    }
  },
};
