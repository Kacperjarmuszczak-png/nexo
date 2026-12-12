import { fail, hmac, json, parseJson, randomToken, warsawDate } from './lib';
import { type Ctx, type D1Database } from './types';

export const STEPS = ['age', 'profile', 'quiz', 'how', 'training', 'done'] as const;
export const GENDERS_ALLOWED = ['kobieta', 'mezczyzna', 'niebinarna', 'inna'];
export const REPORT_REASONS = ['obrazliwe_tresci', 'nekanie', 'grozby', 'tresci_seksualne_bez_zgody', 'falszywy_profil', 'osoba_niepelnoletnia', 'inne'];
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** Terminy moderacji czatu: trafienie ukrywa wiadomość i od razu zawiesza konto do decyzji moderatora. */
export const MODERATION_TERMS = [
  'kurw', 'skurw', 'chuj', 'huj', 'jeban', 'pierdol', 'spierdalaj', 'wypierdalaj', 'suko', 'suka', 'szmat', 'dziwk',
  'cwel', 'ciota', 'lesbo', 'zabije cie', 'zabije ciebie', 'zgwalc', 'wiem gdzie mieszkasz', 'zdechnij', 'zabij sie', 'jestes nikim',
];
/** Propozycje w „Oczekujących”: najwyżej tyle naraz, od jakiego wyniku, po ilu dniach wygasają. */
export const PENDING_CAP = 10;
export const MIN_SCORE = 55;
export const EXPIRE_DAYS = 7;
export const DISCOVER_BATCH = 10;
export const PUSH_EVERY_HOURS = 6;
export const SWEEP_EVERY_MIN = 5;
/** Oczekujące po kropli (4.12.2026): pierwsza osoba od razu, druga po godzinie, potem jedna nowa co 10 minut. */
export const SECOND_SUGGESTION_MIN = 60;
export const NEXT_SUGGESTION_MIN = 10;

export type Handler = (ctx: Ctx, params: string[]) => Promise<Response>;

// ---------------------------------------------------------------------------
// Sesja i pomocnicze zapytania
// ---------------------------------------------------------------------------

export async function sessionUser(ctx: Ctx): Promise<string | null> {
  const auth = ctx.request.headers.get('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return null;
  const row = await ctx.env.DB.prepare('SELECT user_id FROM sessions WHERE token_hash = ?').bind(await hmac(ctx.env.CODE_PEPPER, `s:${token}`)).first<{ user_id: string }>();
  return row?.user_id ?? null;
}
export async function requireUser(ctx: Ctx): Promise<string> {
  const uid = await sessionUser(ctx);
  if (!uid) fail('NEXO_AUTH_REQUIRED', 401);
  // Licznik „Dziś” w panelu: dzień ostatniego wejścia; od 5.12.2026 też dokładny czas („aktywny 5 min temu”) –
  // zapis najwyżej co 2 minuty na osobę.
  const day = warsawDate(ctx.now);
  ctx.waitUntil(ctx.env.DB.prepare('UPDATE profiles SET last_seen = ?, last_active_at = ? WHERE id = ? AND (last_seen IS NULL OR last_seen <> ? OR last_active_at IS NULL OR last_active_at < ?)')
    .bind(day, ctx.now.toISOString(), uid, day, activeThreshold(ctx)).run().catch(() => undefined));
  return uid!;
}
/** Czas ostatniej aktywności zapisujemy najwyżej co 2 minuty (czat odpytuje serwer co kilka sekund). */
export const activeThreshold = (ctx: Ctx) => new Date(ctx.now.getTime() - 120e3).toISOString();
export async function newSession(ctx: Ctx, uid: string): Promise<string> {
  const token = randomToken();
  await ctx.env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)').bind(await hmac(ctx.env.CODE_PEPPER, `s:${token}`), uid, ctx.now.toISOString()).run();
  return token;
}
export const codeHash = (ctx: Ctx, code: string) => hmac(ctx.env.CODE_PEPPER, `k:${code}`);

export async function hasConsent(db: D1Database, uid: string, kind: string): Promise<boolean> {
  return !!(await db.prepare('SELECT 1 FROM consents WHERE user_id = ? AND kind = ? AND withdrawn_at IS NULL').bind(uid, kind).first());
}
export async function advanceStep(db: D1Database, uid: string, step: (typeof STEPS)[number]) {
  const row = await db.prepare('SELECT onboarding_step FROM profiles WHERE id = ?').bind(uid).first<{ onboarding_step: string }>();
  if (row && STEPS.indexOf(row.onboarding_step as (typeof STEPS)[number]) < STEPS.indexOf(step)) {
    await db.prepare('UPDATE profiles SET onboarding_step = ? WHERE id = ?').bind(step, uid).run();
  }
}
export async function isBlockedBetween(db: D1Database, a: string, b: string): Promise<boolean> {
  return !!(await db.prepare('SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)').bind(a, b, b, a).first());
}
export async function matchOf(ctx: Ctx, uid: string, matchId: unknown) {
  const m = await ctx.env.DB.prepare('SELECT * FROM matches WHERE id = ?').bind(String(matchId ?? '')).first<{ id: string; user_a: string; user_b: string; status: string; found_request_by: string | null; created_at: string; ended_by: string | null; ended_at: string | null }>();
  if (!m || (m.user_a !== uid && m.user_b !== uid)) fail('NEXO_NOT_MEMBER', 403);
  return m!;
}
export async function setting(db: D1Database, key: string): Promise<string | null> {
  return (await db.prepare('SELECT wartosc FROM ustawienia WHERE klucz = ?').bind(key).first<{ wartosc: string }>())?.wartosc ?? null;
}
export async function setSetting(db: D1Database, key: string, value: string) {
  await db.prepare('INSERT INTO ustawienia (klucz, wartosc) VALUES (?, ?) ON CONFLICT (klucz) DO UPDATE SET wartosc = excluded.wartosc').bind(key, value).run();
}

// ---------------------------------------------------------------------------
// Zdjęcia: podpisane adresy (jak signedUrl w Supabase), pliki w R2
// ---------------------------------------------------------------------------

export async function photoUrl(ctx: Ctx, userId: string, key: string | null): Promise<string | null> {
  if (!key || !ctx.env.ZDJECIA) return null;
  // ważny do końca następnej godziny – ten sam adres przez godzinę, więc przeglądarka go zapamiętuje
  const exp = Math.ceil(ctx.now.getTime() / 3600000) * 3600 + 3600;
  const sig = (await hmac(ctx.env.CODE_PEPPER, `z:${userId}|${key}|${exp}`)).slice(0, 32);
  return `/api/zdjecie/${encodeURIComponent(userId)}?k=${encodeURIComponent(key)}&e=${exp}&s=${sig}`;
}

/** Zdjęcia profilu (11.12.2026): główne (`photo_key`, do niego odnosi się weryfikacja) i dodatkowe (`photo_keys`) – razem najwyżej tyle. */
export const PROFILE_PHOTOS = 6;
export const allPhotoKeys = (p: { photo_key?: unknown; photo_keys?: unknown }) =>
  [...(p.photo_key ? [String(p.photo_key)] : []), ...parseJson<string[]>((p.photo_keys as string | null) ?? null, [])];
/** Podpisane adresy wszystkich zdjęć (pierwsze = główne); jedno albo żadne – bez listy. */
export async function photoUrls(ctx: Ctx, userId: string, p: { photo_key?: unknown; photo_keys?: unknown }): Promise<string[] | undefined> {
  const keys = allPhotoKeys(p);
  if (keys.length < 2) return undefined;
  return (await Promise.all(keys.map((k) => photoUrl(ctx, userId, k)))).filter((u): u is string => !!u);
}


export const routes: [string, RegExp, Handler][] = [];
export const route = (method: string, path: string, h: Handler) => routes.push([method, new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`), h]);

// Nowe konto: osobisty kod (pokazany raz) + sesja. 5 kont na godzinę z jednego adresu.
/** Rejestracja: domyślnie zamknięta (testy – konto tylko z kodem dostępu); otwiera ją przełącznik w panelu. */
export async function registrationOpen(db: D1Database): Promise<boolean> {
  return (await setting(db, 'rejestracja')) === 'otwarta';
}
route('GET', '/api/rejestracja', async (ctx) => json({ open: await registrationOpen(ctx.env.DB) }));

/** Strona wyłączona przez programistę (przełącznik w panelu): działa tylko panel i ten adres. */
export async function siteOffline(db: D1Database): Promise<boolean> {
  return (await setting(db, 'strona')) === 'wylaczona';
}
/**
 * Co działa przy wyłączonej stronie: panel (z podglądem zdjęć przez podpisane adresy), stan strony i rejestracji,
 * a także zapisy do testów – nabór, czat testera i zgłoszenia problemów (prośba właściciela 29.11.2026).
 */
export const offlineAllowed = (method: string, path: string) =>
  path.startsWith('/api/panel/') || path === '/api/status' || path === '/api/blad' ||
  path === '/api/testy' || path.startsWith('/api/tester/') || path.startsWith('/api/push/') || path === '/api/zgloszenie' || /^\/api\/zgloszenie\/[^/]+\/zdjecie$/.test(path) ||
  (method === 'GET' && (path === '/api/rejestracja' || path.startsWith('/api/zdjecie/') || path === '/api/zgloszenie-zdjecie'));
// przyklad: profil przykładowy (Szymon) w aplikacji – wyłączany w panelu przed premierą (12.12.2026)
route('GET', '/api/status', async (ctx) => json({ wylaczona: await siteOffline(ctx.env.DB), przyklad: (await setting(ctx.env.DB, 'przyklad')) !== 'wylaczony' }));
