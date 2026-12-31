export type KVGetType = "text" | "json";
export type KVPutOptions = { expirationTtl?: number; metadata?: unknown };
export type KVListOptions = { prefix?: string; cursor?: string; limit?: number };
export type KVListKey = { name: string; expiration?: number; metadata?: unknown };
export type KVListResult = { keys: KVListKey[]; list_complete: boolean; cursor?: string };

type D1Row = { key?: string; value?: string; expires_at?: number | null; metadata?: string | null };

export type D1Like = {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = D1Row>(): Promise<T | null>;
      all<T = D1Row>(): Promise<{ results: T[] }>;
      run(): Promise<unknown>;
    };
  };
};

const MAX_LIST = 1000;

function prefixEnd(prefix: string): string {
  return prefix + "\uFFFF";
}

function decodeCursor(cursor: string | undefined): string | null {
  if (!cursor) return null;
  try {
    return atob(cursor);
  } catch {
    return cursor;
  }
}

function encodeCursor(key: string): string {
  return btoa(key);
}

export class D1KV {
  private db: D1Like;
  private now: () => number;
  constructor(db: D1Like, now: () => number = () => Date.now()) {
    this.db = db;
    this.now = now;
  }

  private seconds(): number {
    return Math.floor(this.now() / 1000);
  }

  private live(expiresAt: number | null | undefined): boolean {
    return expiresAt == null || expiresAt > this.seconds();
  }

  async get(key: string): Promise<string | null>;
  async get(key: string, type: "text"): Promise<string | null>;
  async get<T = unknown>(key: string, type: "json"): Promise<T | null>;
  async get<T = unknown>(key: string, type: { type?: KVGetType }): Promise<T | string | null>;
  async get(key: string, type?: KVGetType | { type?: KVGetType }): Promise<string | unknown | null> {
    const row = await this.db
      .prepare("SELECT value, expires_at FROM kv WHERE key = ? LIMIT 1")
      .bind(key)
      .first<D1Row>();
    if (!row || !this.live(row.expires_at)) return null;
    const kind = typeof type === "string" ? type : type?.type;
    if (kind === "json") {
      try {
        return JSON.parse(row.value as string);
      } catch {
        return null;
      }
    }
    return row.value ?? null;
  }

  async put(key: string, value: string, opts?: KVPutOptions): Promise<void> {
    const expires = opts?.expirationTtl != null ? this.seconds() + Math.floor(Number(opts.expirationTtl)) : null;
    const meta = opts?.metadata !== undefined ? JSON.stringify(opts.metadata) : null;
    await this.db
      .prepare("INSERT OR REPLACE INTO kv (key, value, expires_at, metadata) VALUES (?, ?, ?, ?)")
      .bind(key, value, expires, meta)
      .run();
    if (expires != null && Math.random() < 0.02) await this.purgeExpired().catch(() => {});
  }

  async delete(key: string): Promise<void> {
    await this.db.prepare("DELETE FROM kv WHERE key = ?").bind(key).run();
  }

  async purgeExpired(): Promise<void> {
    await this.db.prepare("DELETE FROM kv WHERE expires_at IS NOT NULL AND expires_at <= ?").bind(this.seconds()).run();
  }

  async list(opts?: KVListOptions): Promise<KVListResult> {
    const prefix = opts?.prefix ?? "";
    const limit = Math.min(Math.max(Number(opts?.limit) || 1000, 1), MAX_LIST);
    const after = decodeCursor(opts?.cursor);
    const start = prefix;
    const end = prefixEnd(prefix);
    const now = this.seconds();
    const sql = after
      ? "SELECT key, expires_at, metadata FROM kv WHERE key >= ? AND key < ? AND key > ? AND (expires_at IS NULL OR expires_at > ?) ORDER BY key LIMIT ?"
      : "SELECT key, expires_at, metadata FROM kv WHERE key >= ? AND key < ? AND (expires_at IS NULL OR expires_at > ?) ORDER BY key LIMIT ?";
    const stmt = this.db.prepare(sql);
    const bound = after ? stmt.bind(start, end, after, now, limit + 1) : stmt.bind(start, end, now, limit + 1);
    const { results } = await bound.all<D1Row>();
    const rows = results || [];
    const more = rows.length > limit;
    const page = more ? rows.slice(0, limit) : rows;
    const keys: KVListKey[] = page.map((r) => {
      const item: KVListKey = { name: r.key as string };
      if (r.expires_at != null) item.expiration = r.expires_at;
      if (r.metadata) {
        try {
          item.metadata = JSON.parse(r.metadata);
        } catch {
          item.metadata = r.metadata;
        }
      }
      return item;
    });
    const out: KVListResult = { keys, list_complete: !more };
    if (more && keys.length) out.cursor = encodeCursor(keys[keys.length - 1].name);
    return out;
  }
}

export function bindKV<T extends { DB: D1Like; KV?: D1KV }>(env: T): T & { KV: D1KV } {
  return Object.assign(env, { KV: new D1KV(env.DB) });
}
