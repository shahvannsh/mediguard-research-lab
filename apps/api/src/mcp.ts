import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Hono } from "hono";
import type { JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { verifyToken } from "./auth";

const DISCLAIMER = "MediGuard's alert data covers only batches that regulators reported. No match does not mean a medicine is safe or genuine, and this tool cannot prove either. If in doubt, ask a pharmacist, and report suspected fakes to your state drug control office or CDSCO.";
const KIND: Record<string, string> = { spurious: "spurious or falsified (fake)", nsq: "failed lab quality tests (not necessarily counterfeit)" };

export type McpDeps = { key: JWTVerifyGetKey; issuer: string; publicUrl?: string; allow: (k: string) => Promise<boolean>; engineGet?: (path: string) => Promise<Response> };

/** A read-only MCP server: it exposes only the public alert data, never anything about a user. */
function buildServer(engineGet: (path: string) => Promise<Response>) {
  const server = new McpServer({ name: "mediguard", version: "0.1.0" });
  const call = async (path: string) => { const r = await engineGet(path).catch(() => null); return r?.ok ? ((await r.json()) as any) : null; };
  const text = (t: string, isError = false) => ({ content: [{ type: "text" as const, text: t }], isError });
  const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

  server.registerTool("search_official_alerts", {
    title: "Search official medicine alerts",
    description: "Searches official regulator alert lists (CDSCO India, WHO) of medicines that failed quality tests or were reported as fake. Use it to look up a product, batch number or maker. Always tell the user that no result does not mean a medicine is safe.",
    inputSchema: { query: z.string().trim().min(2).max(100), kind: z.enum(["spurious", "nsq"]).optional(), month: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/).optional() },
    annotations,
  }, async ({ query, kind, month }) => {
    const d = await call(`/alerts/search?${new URLSearchParams({ q: query, kind: kind ?? "", month: month ?? "", authority: "", page: "1" })}`);
    if (!d) return text("The alert data is unavailable right now. Do not assume anything about this medicine; ask a pharmacist.", true);
    const lines = d.rows.slice(0, 10).map((r: any) => `- ${r.product}, batch ${r.batch}, ${KIND[r.kind] ?? r.kind}, ${r.month}, ${r.authority}. Source: ${r.source}`);
    return text(`${d.total} matching entries${d.total > 10 ? " (showing 10)" : ""}.\n${lines.join("\n")}\n\n${DISCLAIMER}`);
  });

  server.registerTool("check_batch", {
    title: "Check a batch against official alerts",
    description: "Checks whether a product and batch number appear in official regulator alert lists. A match needs both the batch and the product. Report the result exactly, including the limits. Never say a medicine is genuine or safe.",
    inputSchema: { product: z.string().trim().min(2).max(200), batch: z.string().trim().min(2).max(60) },
    annotations,
  }, async ({ product, batch }) => {
    const d = await call(`/alerts/check?${new URLSearchParams({ product, batch })}`);
    if (!d) return text("The alert data is unavailable right now. Do not assume anything about this medicine; ask a pharmacist.", true);
    return text(`${d.hit ? "MATCH FOUND." : "No match found."}\n${d.findings.map((f: any) => `- ${f.text}`).join("\n")}\n\n${DISCLAIMER}`);
  });
  return server;
}

export function mcpRoutes(app: Hono<any>, { key, issuer, publicUrl, allow, engineGet }: McpDeps) {
  const base = (url: string) => (publicUrl ?? new URL(url).origin).replace(/\/$/, "");
  const metadata = (url: string) => `${base(url)}/.well-known/oauth-protected-resource`;

  // Tells an AI app where to sign the user in: our Supabase project is the authorization server.
  app.get("/.well-known/oauth-protected-resource", (c) => c.json({ resource: `${base(c.req.url)}/mcp`, authorization_servers: [issuer], bearer_methods_supported: ["header"] }));

  app.all("/mcp", async (c) => {
    const challenge = { "www-authenticate": `Bearer resource_metadata="${metadata(c.req.url)}"` };
    const token = c.req.header("authorization")?.match(/^Bearer (.+)$/)?.[1];
    const who = token ? await verifyToken(token, key, issuer) : null;
    if (!who) return c.json({ error: "unauthorized" }, 401, challenge);
    if (!who.clientId) return c.json({ error: "this endpoint is only for connected AI apps" }, 403);   // a normal web session is not accepted here
    if (!(await allow(`mcp:${who.userId}`))) return c.json({ error: "too many requests" }, 429);
    if (!engineGet) return c.json({ error: "not configured" }, 503);
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await buildServer(engineGet).connect(transport);   // a fresh server per request: nothing is remembered between requests
    return transport.handleRequest(c.req.raw);
  });
}
