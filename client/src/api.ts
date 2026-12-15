import type { WorldInfo } from "@mpgame/shared";

let token = localStorage.getItem("token") ?? "";

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

export const api = {
  get token() { return token; },
  hasToken: () => !!token,
  async login(name: string) {
    const r = await call<{ token: string; user: { id: string; name: string } }>("POST", "/api/login", { name });
    token = r.token;
    localStorage.setItem("token", token);
    return r.user;
  },
  logout() { token = ""; localStorage.removeItem("token"); },
  worlds: () => call<WorldInfo[]>("GET", "/api/worlds"),
  createWorld: (name: string) => call<WorldInfo>("POST", "/api/worlds", { name }),
};
