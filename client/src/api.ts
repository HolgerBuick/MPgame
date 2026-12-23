import type { WorldInfo } from "@mpgame/shared";

let token = localStorage.getItem("token") ?? "";

/** An API error; status 0 = no answer (offline, or the server is restarting for an update). */
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response, data: { error?: string };
  try {
    res = await fetch(path, {
      method,
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    data = await res.json();
  } catch {
    throw new ApiError("No connection", 0);
  }
  if (!res.ok) throw new ApiError(data.error ?? "Request failed", res.status);
  return data as T;
}

export interface Me { id: string; name: string; admin: boolean; mustChange: boolean }
export interface AdminWorld extends WorldInfo { members: string[]; created: number; ownerName: string; memberNames: string[] }
/** An idea or problem a player sent, or an error a browser reported (kept on the server for the admins). */
export interface Report { at: number; kind: "feedback" | "error"; name: string; world?: string; text: string }
/** Anonymous sums for the admin area (server/src/numbers.ts). */
export interface Numbers {
  players: number; active1: number; active7: number; worlds: number; islands: number;
  goals: [string, number][]; levels: [string, number][]; stuck: [number, number][]; totals: Record<string, number>;
}
export interface AdminUser { id: string; name: string; admin: boolean; created: number; lastLogin: number | null; worlds: string[] }

function setLogin(r: { token: string; user: Me }) {
  token = r.token;
  localStorage.setItem("token", token);
  localStorage.setItem("name", r.user.name); // to fill in the name field next time
  return r.user;
}

export const api = {
  get token() { return token; },
  hasToken: () => !!token,
  login: async (name: string, password: string) => setLogin(await call("POST", "/api/login", { name, password })),
  register: async (name: string, password: string) => setLogin(await call("POST", "/api/register", { name, password })),
  me: () => call<Me>("GET", "/api/me"),
  /** Changing the password ends other logins; this device gets a fresh token. */
  changePassword: async (old: string, password: string) => setLogin(await call("POST", "/api/password", { old, password })),
  logout() { token = ""; localStorage.removeItem("token"); },
  worlds: () => call<WorldInfo[]>("GET", "/api/worlds"),
  createWorld: (name: string) => call<WorldInfo>("POST", "/api/worlds", { name }),
  feedback: (text: string, world: string) => call("POST", "/api/feedback", { text, world }),
  /** Reminders (push): the server's key and how many devices of mine get them; switch this device on or off. */
  push: () => call<{ key: string; devices: number }>("GET", "/api/push"),
  pushOn: (sub: unknown, lang: string, tz: number) => call("POST", "/api/push", { sub, lang, tz }),
  pushOff: (endpoint: string) => call("POST", "/api/push/off", { endpoint }),
  /** Fire and forget: reporting an error must never cause another one. */
  reportError: (text: string) => { call("POST", "/api/report", { text }).catch(() => {}); },
  admin: {
    worlds: () => call<AdminWorld[]>("GET", "/api/admin/worlds"),
    deleteWorld: (id: string) => call("DELETE", `/api/admin/worlds/${encodeURIComponent(id)}`),
    deleteAllWorlds: () => call<{ deleted: number }>("DELETE", "/api/admin/worlds"),
    users: () => call<AdminUser[]>("GET", "/api/admin/users"),
    deleteUser: (id: string) => call("DELETE", `/api/admin/users/${encodeURIComponent(id)}`),
    setPassword: (id: string, password: string) => call("POST", `/api/admin/users/${encodeURIComponent(id)}/password`, { password }),
    reports: () => call<Report[]>("GET", "/api/admin/reports"),
    numbers: () => call<Numbers>("GET", "/api/admin/numbers"),
    clearReports: () => call("DELETE", "/api/admin/reports"),
    setAdmin: (id: string, admin: boolean) => call("POST", `/api/admin/users/${encodeURIComponent(id)}/admin`, { admin }),
  },
};
