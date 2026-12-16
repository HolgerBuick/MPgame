// Signed login tokens (HMAC). A token names an account and its password version;
// it stops working when the password changes or the account is deleted.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const SECRET = process.env.AUTH_SECRET ?? randomBytes(32).toString("hex");
if (!process.env.AUTH_SECRET) {
  console.warn("AUTH_SECRET not set: tokens are invalidated on every restart.");
}

/** A logged-in player, as the game sees them. */
export interface User {
  id: string;
  name: string;
}

interface TokenData { id: string; pv: number }

const sign = (payload: string) => createHmac("sha256", SECRET).update(payload).digest("base64url");

export function issueToken(id: string, pv: number): string {
  const payload = Buffer.from(JSON.stringify({ id, pv } satisfies TokenData)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** The token's contents if its signature is right (the caller still checks the account). */
export function readToken(token: string | undefined | null): TokenData | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const u = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof u.id === "string" && typeof u.pv === "number" ? u : null;
  } catch {
    return null;
  }
}
