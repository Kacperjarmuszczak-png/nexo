// Nexo lokalnie (12.12.2026): prawdziwy serwer (server/app.ts) na SQLite z Node + zbudowana strona z `dist`.
// Tak jak Cloudflare Pages: /api/... → handle(), reszta – pliki z dist, a nieznane adresy → index.html (aplikacja jednostronicowa).
import { handle } from '../../server/app';
import { resetSchemaFlag } from '../../server/db';
import type { Env } from '../../server/types';
import { fakeD1, fakeR2 } from '../cloudflare';

type NodeReq = AsyncIterable<Uint8Array> & { method?: string; url?: string; headers: Record<string, string | string[] | undefined> };
type NodeRes = { writeHead(status: number, headers: Record<string, string>): void; end(body?: Uint8Array): void };
type HttpServer = { listen(port: number, cb: () => void): void; address(): { port: number }; close(cb: () => void): void };
const builtin = (process as unknown as { getBuiltinModule(n: string): unknown }).getBuiltinModule;
const http = builtin('node:http') as { createServer(h: (req: NodeReq, res: NodeRes) => void): HttpServer };
const fs = builtin('node:fs') as { existsSync(p: string): boolean; statSync(p: string): { isFile(): boolean }; readFileSync(p: string): Uint8Array };
const path = builtin('node:path') as { join(...p: string[]): string; extname(p: string): string; normalize(p: string): string };

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2',
};

export interface LocalNexo { url: string; env: Env; close(): Promise<void> }

export async function startLocalNexo(dist: string): Promise<LocalNexo> {
  resetSchemaFlag();
  const env: Env = { DB: fakeD1(), ZDJECIA: fakeR2(), CODE_PEPPER: 'pieprz-lokalny', ATTR_KEY: 'klucz-lokalny', ADMIN_KEY: 'haslo-panelu' };
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        const chunks: Uint8Array[] = [];
        for await (const c of req) chunks.push(c);
        const body = chunks.length ? new Uint8Array(chunks.reduce((n, c) => n + c.length, 0)) : undefined;
        if (body) chunks.reduce((o, c) => { body.set(c, o); return o + c.length; }, 0);
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
        const r = await handle(new Request(`http://localhost${url.pathname}${url.search}`, {
          method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
        }), env, (p) => void p.catch(() => undefined));
        const out: Record<string, string> = {};
        r.headers.forEach((v, k) => { out[k] = v; });
        res.writeHead(r.status, out);
        res.end(new Uint8Array(await r.arrayBuffer()));
        return;
      }
      let file = path.join(dist, path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, ''));
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(dist, 'index.html');
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      res.end(fs.readFileSync(file));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end(new TextEncoder().encode(String(e)));
    }
  });
  await new Promise<void>((ok) => server.listen(0, ok));
  return {
    url: `http://localhost:${server.address().port}`,
    env,
    close: () => new Promise<void>((ok) => server.close(() => ok())),
  };
}
