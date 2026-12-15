// Minimal signed-token auth. PLACEHOLDER: replace "guest login" with a real
// provider (e.g. Firebase Auth) and verify its ID token in verifyToken().
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const SECRET = process.env.AUTH_SECRET ?? randomBytes(32).toString("hex");
if (!process.env.AUTH_SECRET) {
  console.warn("AUTH_SECRET not set: tokens are invalidated on every restart.");
}

export interface User {
  id: string;
  name: string;
}

const sign = (payload: string) => createHmac("sha256", SECRET).update(payload).digest("base64url");

export function issueToken(user: User): string {
  const payload = Buffer.from(JSON.stringify(user)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token: string | undefined | null): User | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const u = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof u.id === "string" && typeof u.name === "string" ? u : null;
  } catch {
    return null;
  }
}

export function guestLogin(name: string): { user: User; token: string } {
  const clean = name.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 16) || "Player";
  const user = { id: "g_" + randomBytes(8).toString("hex"), name: clean };
  return { user, token: issueToken(user) };
}
