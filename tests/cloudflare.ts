// Atrapy Cloudflare do testów: D1 na prawdziwym SQLite z Node, R2 w pamięci.
// Używają ich testy serwera (server.test.ts) i test w przeglądarce (e2e/).
import type { D1Database, D1PreparedStatement, R2Bucket } from '../server/types';

type Sqlite = { prepare(sql: string): { all(...a: unknown[]): unknown[]; run(...a: unknown[]): { changes: number; lastInsertRowid: number } }; exec(sql: string): void };
const { DatabaseSync } = (process as unknown as { getBuiltinModule(n: string): { DatabaseSync: new (p: string) => Sqlite } }).getBuiltinModule('node:sqlite');

export function fakeD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql: string, args: unknown[] = []): D1PreparedStatement => ({
    bind: (...a) => stmt(sql, a),
    async first<T>() { return ((db.prepare(sql).all(...args)[0] as T) ?? null); },
    async all<T>() { return { results: db.prepare(sql).all(...args) as T[] }; },
    async run() { const r = db.prepare(sql).run(...args); return { results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return {
    prepare: (sql) => stmt(sql),
    async batch(list) {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const s of list) out.push(await s.run());
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

export function fakeR2(): R2Bucket & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    async put(k, v) { files.set(k, new Uint8Array(v as ArrayBuffer)); },
    async get(k, o) {
      const b = files.get(k);
      if (!b) return null;
      const r = o?.range;
      return { body: r ? b.slice(r.offset, r.length !== undefined ? r.offset + r.length : undefined) : b, size: b.length };
    },
    async delete(k) { for (const x of Array.isArray(k) ? k : [k]) files.delete(x); },
  };
}
