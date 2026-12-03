// Minimalne typy środowiska Cloudflare (bez zależności od @cloudflare/workers-types).

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  meta?: { changes?: number; last_row_id?: number };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

export interface R2Object {
  body: ReadableStream | ArrayBuffer | Uint8Array;
  httpMetadata?: { contentType?: string };
  /** Pełny rozmiar pliku (także przy pobieraniu fragmentu). */
  size?: number;
}

export interface R2Bucket {
  put(key: string, value: ArrayBuffer | Uint8Array, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string, opts?: { range?: { offset: number; length?: number } }): Promise<R2Object | null>;
  delete(keys: string | string[]): Promise<void>;
}

/**
 * Ustawienia projektu w Cloudflare (Settings → Bindings / Variables and Secrets):
 * - DB: baza D1 (tabele tworzą się same przy pierwszym użyciu),
 * - ZDJECIA: zasobnik R2 na zdjęcia profilowe (bez niego reszta działa, tylko bez zdjęć),
 * - CODE_PEPPER: długi losowy tekst – kody kont i sesje są przechowywane jako HMAC z nim,
 * - ATTR_KEY: długi losowy tekst – klucz szyfrowania płci i tego, kogo ktoś szuka (RODO art. 9),
 * - ADMIN_KEY: hasło do panelu /admin.
 */
export interface Env {
  DB?: D1Database;
  ZDJECIA?: R2Bucket;
  CODE_PEPPER?: string;
  ATTR_KEY?: string;
  ADMIN_KEY?: string;
}

export interface Ctx {
  request: Request;
  env: Required<Pick<Env, 'DB' | 'CODE_PEPPER' | 'ATTR_KEY'>> & Env;
  url: URL;
  waitUntil: (p: Promise<unknown>) => void;
  /** Teraz (do testów można podmienić). */
  now: Date;
}
