import { jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { z } from "zod";

/** Checks a Supabase-issued token. Returns the user id and, for tokens issued to a connected AI app, its client id. */
export async function verifyToken(token: string, key: JWTVerifyGetKey, issuer: string): Promise<{ userId: string; clientId: string | null } | null> {
  try {
    const { payload } = await jwtVerify(token, key, { issuer, audience: "authenticated", algorithms: ["ES256", "RS256"], requiredClaims: ["exp", "sub"] });
    const p = payload as JWTPayload & { client_id?: unknown };
    return { userId: z.string().uuid().parse(p.sub), clientId: typeof p.client_id === "string" && p.client_id ? p.client_id : null };
  } catch { return null; }
}
