// Player accounts: name + password. Stored as one JSON file next to the worlds folder.
// Passwords are never stored, only a salted scrypt hash.
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (pw: string, salt: string, len: number) => Promise<Buffer>;

export interface Account {
  id: string;
  name: string;
  hash: string; // hex
  salt: string; // hex
  admin: boolean;
  /** must choose a new password before doing anything else (the first admin starts with admin/admin) */
  mustChange: boolean;
  /** bumped on every password change, so older login tokens stop working */
  pv: number;
  created: number;
  lastLogin: number | null;
}

export const NAME_MIN = 3, NAME_MAX = 16, PW_MIN = 4, PW_MAX = 100;
export const cleanName = (name: string) => name.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, NAME_MAX);
const key = (name: string) => cleanName(name).toLowerCase();

async function hashPassword(pw: string) {
  const salt = randomBytes(16).toString("hex");
  return { salt, hash: (await scrypt(pw, salt, 32)).toString("hex") };
}

export class UserStore {
  private byId = new Map<string, Account>();
  private saving = Promise.resolve();

  constructor(private file: string) {}

  async load() {
    try {
      for (const a of JSON.parse(await readFile(this.file, "utf8")) as Account[]) this.byId.set(a.id, a);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; // a broken file must not be overwritten
    }
    if (![...this.byId.values()].some((a) => a.admin)) {
      // First start: an admin "admin" with password "admin", who has to change it at the first login.
      const existing = this.find("admin");
      if (existing) existing.admin = true;
      else await this.create("admin", "admin", { admin: true, mustChange: true });
      console.log("Admin account: name 'admin' (initial password 'admin', must be changed at first login)");
      await this.save();
    }
    console.log(`Loaded ${this.byId.size} account(s)`);
  }

  private save() {
    // one write at a time, always the latest state
    this.saving = this.saving.then(async () => {
      await mkdir(dirname(this.file), { recursive: true });
      await writeFile(this.file + ".tmp", JSON.stringify([...this.byId.values()], null, 1));
      await rename(this.file + ".tmp", this.file);
    }).catch((e) => console.error("saving accounts failed", e));
    return this.saving;
  }

  get(id: string) { return this.byId.get(id); }
  all() { return [...this.byId.values()]; }
  find(name: string) {
    const k = key(name);
    for (const a of this.byId.values()) if (a.name.toLowerCase() === k) return a;
    return undefined;
  }

  /** Creates an account; throws a user-facing message if the name or password is not acceptable. */
  async create(name: string, password: string, opts: { admin?: boolean; mustChange?: boolean } = {}): Promise<Account> {
    const clean = cleanName(name);
    if (clean.length < NAME_MIN) throw new Error("nameShort");
    if (password.length < PW_MIN || password.length > PW_MAX) throw new Error("passwordShort");
    if (this.find(clean)) throw new Error("nameTaken");
    const a: Account = {
      id: "u_" + randomBytes(8).toString("hex"), name: clean, ...(await hashPassword(password)),
      admin: !!opts.admin, mustChange: !!opts.mustChange, pv: 1, created: Date.now(), lastLogin: opts.admin ? null : Date.now(),
    };
    this.byId.set(a.id, a);
    await this.save();
    return a;
  }

  /** The account if name and password match, else null. */
  async check(name: string, password: string): Promise<Account | null> {
    const a = this.find(name);
    // compute a hash even for unknown names, so the answer time doesn't reveal which names exist
    const h = await scrypt(password.slice(0, PW_MAX), a?.salt ?? "0".repeat(32), 32);
    if (!a || !timingSafeEqual(h, Buffer.from(a.hash, "hex"))) return null;
    a.lastLogin = Date.now();
    void this.save();
    return a;
  }

  async setPassword(a: Account, password: string) {
    if (password.length < PW_MIN || password.length > PW_MAX) throw new Error("passwordShort");
    Object.assign(a, await hashPassword(password));
    a.pv++;
    a.mustChange = false;
    await this.save();
  }

  async setAdmin(a: Account, admin: boolean) {
    a.admin = admin;
    await this.save();
  }

  async delete(id: string) {
    this.byId.delete(id);
    await this.save();
  }
}
