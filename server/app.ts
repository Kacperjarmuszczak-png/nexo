// API Nexo na Cloudflare (Pages Functions + D1 + R2). Wszystkie adresy: /api/... (functions/api/[[sciezka]].ts przekazuje tu każde zapytanie).
// Od 12.12.2026 podzielone na części: core.ts (sesja, ustawienia, zdjęcia, lista adresów), matching.ts (pula, propozycje, sweep, powiadomienia, karty)
// i routes/*.ts – adresy według tematu. Każdy plik z routes/ dopisuje swoje adresy przez route() przy wczytaniu, więc tu tylko je importujemy.
import { ensureSchema } from './db';
import { ApiError, json } from './lib';
import { type Ctx, type Env } from './types';
import { offlineAllowed, routes, siteOffline } from './core';
import { sweep } from './matching';
import './routes/account';
import './routes/discover';
import './routes/chat';
import './routes/feedback';
import './routes/testers';
import './routes/push';
import './routes/panel';
import './routes/passkeys';

export * from './core';
export * from './matching';
export * from './routes/account';
export * from './routes/discover';
export * from './routes/chat';
export * from './routes/feedback';
export * from './routes/testers';
export * from './routes/push';
export * from './routes/panel';
export * from './routes/passkeys';

// ---------------------------------------------------------------------------
// Wejście
// ---------------------------------------------------------------------------

export async function handle(request: Request, env: Env, waitUntil: (p: Promise<unknown>) => void = () => undefined, now = new Date()): Promise<Response> {
  const missing = [!env.DB && 'DB', !env.CODE_PEPPER && 'CODE_PEPPER', !env.ATTR_KEY && 'ATTR_KEY'].filter(Boolean);
  if (missing.length) return json({ blad: 'NEXO_BACKEND_OFF', brak: missing }, 503);
  const url = new URL(request.url);
  const ctx: Ctx = { request, env: env as Ctx['env'], url, waitUntil, now };
  try {
    await ensureSchema(env.DB!);
    if (!offlineAllowed(request.method, url.pathname) && (await siteOffline(env.DB!))) {
      return json({ blad: 'NEXO_OFFLINE' }, 503);
    }
    for (const [method, re, h] of routes) {
      const m = re.exec(url.pathname);
      if (m && method === request.method) {
        const res = await h(ctx, m.slice(1));
        if (!url.pathname.startsWith('/api/zdjecie/') && !url.pathname.startsWith('/api/zgloszenie-zdjecie')) waitUntil(sweep(ctx).catch(() => undefined));
        return res;
      }
    }
    return json({ blad: 'NEXO_NOT_FOUND' }, 404);
  } catch (e) {
    if (e instanceof ApiError) return json({ blad: e.code }, e.status);
    console.error(e);
    // Błąd serwera też trafia do panelu (10.12.2026) – z adresem, bez treści zapytania.
    if (env.DB) {
      const msg = `Serwer: ${e instanceof Error ? e.message : String(e)}`.slice(0, 600);
      waitUntil(env.DB.prepare("INSERT INTO client_errors (kind, message, screen, created_at) VALUES ('server', ?, ?, ?)").bind(msg, `${request.method} ${url.pathname}`, now.toISOString()).run().catch(() => undefined));
    }
    return json({ blad: 'NEXO_SERVER' }, 500);
  }
}
