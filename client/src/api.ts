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

export const api = {
  get token() { return token; },
  hasToken: () => !!token,
  async login(name: string) {
    const r = await call<{ token: string; user: { id: string; name: string } }>("POST", "/api/login", { name });
    token = r.token;
    localStorage.setItem("token", token);
    localStorage.setItem("name", r.user.name); // to fill in the name field next time
    return r.user;
  },
  logout() { token = ""; localStorage.removeItem("token"); },
  worlds: () => call<WorldInfo[]>("GET", "/api/worlds"),
  createWorld: (name: string) => call<WorldInfo>("POST", "/api/worlds", { name }),
};
