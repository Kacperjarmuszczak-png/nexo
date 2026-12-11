// API Nexo na Cloudflare (Pages Functions + D1 + R2). Odpowiednik dawnych funkcji SQL i Edge Functions Supabase.
// Wszystkie adresy: /api/... (functions/api/[[sciezka]].ts przekazuje tu każde zapytanie).
import {
  isGender,
  learnPreferences,
  detectAbuse,
  neutralModel,
  rankCandidates,
  toVector,
  trainingProfileById,
  MAX_TAGS,
  cleanLookPrefs,
  cleanLooks,
  combinedConfidence,
  isVisibleAsCandidate,
  LAUNCH_GRACE_MS,
  QUIZ_VERSION,
  shapeFromAnswers,
  validAnswers,
  type Gender,
  type LearningSignal,
  type MatchPerson,
  type PreferenceModel,
} from '../shared/matching/index.ts';
import { ensureSchema, USER_TABLES } from './db';
import { GHOST_DAYS, GOODBYE_LEN, GOODBYES } from '../shared/goodbye.ts';
import { notify, validSubscription, vapidKeys } from './webpush';
import { normalizeTesterNick } from '../shared/testerNick.ts';
import { PAIR_QUESTIONS, pairQuestionIndex } from '../shared/pairQuestions.ts';
import { scamWarning } from '../shared/scam.ts';
import { cleanPrompts } from '../shared/profilePrompts.ts';
import {
  ApiError, ageOn, body, clientIp, decrypt, encrypt, equal, fail, hmac, json, newAccountCode, normalizeCode, parseJson,
  checkPassword, hashPassword, newAccessCode, newTempPassword, normalizeAccessCode, randomToken, recordAttempt, tooMany, warsawDate, warsawDayStartIso,
} from './lib';
import type { Ctx, D1Database, Env } from './types';

const STEPS = ['age', 'profile', 'quiz', 'how', 'training', 'done'] as const;
const GENDERS_ALLOWED = ['kobieta', 'mezczyzna', 'niebinarna', 'inna'];
const REPORT_REASONS = ['obrazliwe_tresci', 'nekanie', 'grozby', 'tresci_seksualne_bez_zgody', 'falszywy_profil', 'osoba_niepelnoletnia', 'inne'];
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** Terminy moderacji czatu: trafienie ukrywa wiadomość i od razu zawiesza konto do decyzji moderatora. */
export const MODERATION_TERMS = [
  'kurw', 'skurw', 'chuj', 'huj', 'jeban', 'pierdol', 'spierdalaj', 'wypierdalaj', 'suko', 'suka', 'szmat', 'dziwk',
  'cwel', 'ciota', 'lesbo', 'zabije cie', 'zabije ciebie', 'zgwalc', 'wiem gdzie mieszkasz', 'zdechnij', 'zabij sie', 'jestes nikim',
];
/** Propozycje w „Oczekujących”: najwyżej tyle naraz, od jakiego wyniku, po ilu dniach wygasają. */
const PENDING_CAP = 10;
const MIN_SCORE = 55;
const EXPIRE_DAYS = 7;
const DISCOVER_BATCH = 10;
const PUSH_EVERY_HOURS = 6;
const SWEEP_EVERY_MIN = 5;
/** Oczekujące po kropli (4.12.2026): pierwsza osoba od razu, druga po godzinie, potem jedna nowa co 10 minut. */
const SECOND_SUGGESTION_MIN = 60;
const NEXT_SUGGESTION_MIN = 10;

type Handler = (ctx: Ctx, params: string[]) => Promise<Response>;

// ---------------------------------------------------------------------------
// Sesja i pomocnicze zapytania
// ---------------------------------------------------------------------------

async function sessionUser(ctx: Ctx): Promise<string | null> {
  const auth = ctx.request.headers.get('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return null;
  const row = await ctx.env.DB.prepare('SELECT user_id FROM sessions WHERE token_hash = ?').bind(await hmac(ctx.env.CODE_PEPPER, `s:${token}`)).first<{ user_id: string }>();
  return row?.user_id ?? null;
}
async function requireUser(ctx: Ctx): Promise<string> {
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
const activeThreshold = (ctx: Ctx) => new Date(ctx.now.getTime() - 120e3).toISOString();
async function newSession(ctx: Ctx, uid: string): Promise<string> {
  const token = randomToken();
  await ctx.env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)').bind(await hmac(ctx.env.CODE_PEPPER, `s:${token}`), uid, ctx.now.toISOString()).run();
  return token;
}
const codeHash = (ctx: Ctx, code: string) => hmac(ctx.env.CODE_PEPPER, `k:${code}`);

async function hasConsent(db: D1Database, uid: string, kind: string): Promise<boolean> {
  return !!(await db.prepare('SELECT 1 FROM consents WHERE user_id = ? AND kind = ? AND withdrawn_at IS NULL').bind(uid, kind).first());
}
async function advanceStep(db: D1Database, uid: string, step: (typeof STEPS)[number]) {
  const row = await db.prepare('SELECT onboarding_step FROM profiles WHERE id = ?').bind(uid).first<{ onboarding_step: string }>();
  if (row && STEPS.indexOf(row.onboarding_step as (typeof STEPS)[number]) < STEPS.indexOf(step)) {
    await db.prepare('UPDATE profiles SET onboarding_step = ? WHERE id = ?').bind(step, uid).run();
  }
}
async function isBlockedBetween(db: D1Database, a: string, b: string): Promise<boolean> {
  return !!(await db.prepare('SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)').bind(a, b, b, a).first());
}
async function matchOf(ctx: Ctx, uid: string, matchId: unknown) {
  const m = await ctx.env.DB.prepare('SELECT * FROM matches WHERE id = ?').bind(String(matchId ?? '')).first<{ id: string; user_a: string; user_b: string; status: string; found_request_by: string | null; created_at: string; ended_by: string | null; ended_at: string | null }>();
  if (!m || (m.user_a !== uid && m.user_b !== uid)) fail('NEXO_NOT_MEMBER', 403);
  return m!;
}
async function setting(db: D1Database, key: string): Promise<string | null> {
  return (await db.prepare('SELECT wartosc FROM ustawienia WHERE klucz = ?').bind(key).first<{ wartosc: string }>())?.wartosc ?? null;
}
async function setSetting(db: D1Database, key: string, value: string) {
  await db.prepare('INSERT INTO ustawienia (klucz, wartosc) VALUES (?, ?) ON CONFLICT (klucz) DO UPDATE SET wartosc = excluded.wartosc').bind(key, value).run();
}

// ---------------------------------------------------------------------------
// Zdjęcia: podpisane adresy (jak signedUrl w Supabase), pliki w R2
// ---------------------------------------------------------------------------

async function photoUrl(ctx: Ctx, userId: string, key: string | null): Promise<string | null> {
  if (!key || !ctx.env.ZDJECIA) return null;
  // ważny do końca następnej godziny – ten sam adres przez godzinę, więc przeglądarka go zapamiętuje
  const exp = Math.ceil(ctx.now.getTime() / 3600000) * 3600 + 3600;
  const sig = (await hmac(ctx.env.CODE_PEPPER, `z:${userId}|${key}|${exp}`)).slice(0, 32);
  return `/api/zdjecie/${encodeURIComponent(userId)}?k=${encodeURIComponent(key)}&e=${exp}&s=${sig}`;
}

/** Zdjęcia profilu (11.12.2026): główne (`photo_key`, do niego odnosi się weryfikacja) i dodatkowe (`photo_keys`) – razem najwyżej tyle. */
export const PROFILE_PHOTOS = 6;
const allPhotoKeys = (p: { photo_key?: unknown; photo_keys?: unknown }) =>
  [...(p.photo_key ? [String(p.photo_key)] : []), ...parseJson<string[]>((p.photo_keys as string | null) ?? null, [])];
/** Podpisane adresy wszystkich zdjęć (pierwsze = główne); jedno albo żadne – bez listy. */
async function photoUrls(ctx: Ctx, userId: string, p: { photo_key?: unknown; photo_keys?: unknown }): Promise<string[] | undefined> {
  const keys = allPhotoKeys(p);
  if (keys.length < 2) return undefined;
  return (await Promise.all(keys.map((k) => photoUrl(ctx, userId, k)))).filter((u): u is string => !!u);
}

// ---------------------------------------------------------------------------
// Algorytm: pula, wykluczenia, model preferencji
// ---------------------------------------------------------------------------

/** onBreak – tryb przerwy (10.12.2026): osoba nie dostaje nowych propozycji i nikomu jej nie proponujemy. */
interface PoolEntry { person: MatchPerson; model: PreferenceModel; onBreak?: boolean }

async function loadPool(ctx: Ctx): Promise<PoolEntry[]> {
  const { results } = await ctx.env.DB.prepare(
    `SELECT p.id, p.status, p.created_at, p.on_break, s.gender_enc, s.seeking_enc, pp.birthdate, pp.min_age, pp.max_age, q.answers, q.tags, pm.model,
       l.own AS looks, l.likes AS look_prefs
     FROM profiles p
     JOIN profile_private pp ON pp.user_id = p.id
     JOIN sensitive_attributes s ON s.user_id = p.id
     JOIN quiz_responses q ON q.user_id = p.id
     JOIN preference_models pm ON pm.user_id = p.id
     LEFT JOIN looks l ON l.user_id = p.id
     WHERE p.status = 'active'
       AND EXISTS (SELECT 1 FROM consents c WHERE c.user_id = p.id AND c.kind = 'special_category' AND c.withdrawn_at IS NULL)`,
  ).all<{ id: string; status: MatchPerson['status']; created_at: string; on_break: number | null; gender_enc: string; seeking_enc: string; birthdate: string; min_age: number; max_age: number; answers: string; tags: string; model: string; looks: string | null; look_prefs: string | null }>();
  const out: PoolEntry[] = [];
  for (const r of results) {
    const age = ageOn(r.birthdate, ctx.now);
    if (age < 18) continue;
    const gender = await decrypt(ctx.env.ATTR_KEY, r.gender_enc);
    if (!isGender(gender)) continue;
    const seeking = (await decrypt(ctx.env.ATTR_KEY, r.seeking_enc)).split(',').filter(isGender) as Gender[];
    out.push({
      person: { id: r.id, status: r.status, gender, seeking, age, createdAt: r.created_at, minAge: r.min_age, maxAge: r.max_age, answers: JSON.parse(r.answers), tags: JSON.parse(r.tags),
        looks: parseJson(r.looks, {}), lookPrefs: parseJson(r.look_prefs, {}) },
      model: JSON.parse(r.model),
      onBreak: !!r.on_break,
    });
  }
  return out;
}

async function excludedIds(db: D1Database, uid: string): Promise<Set<string>> {
  // Osobne zapytania: Cloudflare D1 nie przyjmuje długich łańcuchów UNION („too many terms in compound SELECT”).
  const queries = [
    'SELECT target_id AS id FROM decisions WHERE actor_id = ?',
    "SELECT actor_id AS id FROM decisions WHERE target_id = ? AND decision = 'reject'",
    'SELECT blocked_id AS id FROM blocks WHERE blocker_id = ?',
    'SELECT blocker_id AS id FROM blocks WHERE blocked_id = ?',
    'SELECT reported_id AS id FROM reports WHERE reporter_id = ?',
    'SELECT reporter_id AS id FROM reports WHERE reported_id = ? AND reporter_id IS NOT NULL',
  ];
  const out = new Set<string>();
  for (const q of queries) for (const r of (await db.prepare(q).bind(uid).all<{ id: string }>()).results) out.add(r.id);
  const { results } = await db.prepare('SELECT user_a, user_b FROM matches WHERE user_a = ? OR user_b = ?').bind(uid, uid).all<{ user_a: string; user_b: string }>();
  for (const m of results) out.add(m.user_a === uid ? m.user_b : m.user_a);
  return out;
}

/** Model z treningu (profile przykładowe) i z decyzji o prawdziwych osobach. */
async function recomputeModel(ctx: Ctx, uid: string): Promise<PreferenceModel | null> {
  const db = ctx.env.DB;
  const quiz = await db.prepare('SELECT answers FROM quiz_responses WHERE user_id = ?').bind(uid).first<{ answers: string }>();
  if (!quiz) return null;
  const self = toVector(JSON.parse(quiz.answers));
  const signals: LearningSignal[] = [];
  const { results: swipes } = await db.prepare('SELECT profile_id, liked FROM training_swipes WHERE user_id = ?').bind(uid).all<{ profile_id: string; liked: number }>();
  for (const s of swipes) {
    const p = trainingProfileById(s.profile_id);
    if (p) signals.push({ vector: toVector(p.answers), tags: p.tags, liked: !!s.liked });
  }
  const { results: decisions } = await db.prepare(
    'SELECT d.decision, q.answers, q.tags FROM decisions d JOIN quiz_responses q ON q.user_id = d.target_id WHERE d.actor_id = ?',
  ).bind(uid).all<{ decision: string; answers: string; tags: string }>();
  for (const d of decisions) signals.push({ vector: toVector(JSON.parse(d.answers)), tags: JSON.parse(d.tags), liked: d.decision === 'approve' });
  const model = signals.length ? learnPreferences(self, signals) : neutralModel(self);
  await db.prepare('INSERT INTO preference_models (user_id, model, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET model = excluded.model, updated_at = excluded.updated_at')
    .bind(uid, JSON.stringify(model), ctx.now.toISOString()).run();
  return model;
}

async function insertSuggestions(ctx: Ctx, uid: string, kind: 'daily' | 'discover', ranked: ReturnType<typeof rankCandidates>) {
  if (!ranked.length) return;
  const date = warsawDate(ctx.now);
  await ctx.env.DB.batch(ranked.map((r) => ctx.env.DB.prepare(
    `INSERT INTO suggestions (user_id, candidate_id, kind, score, breakdown, shared_tags, looks_matched, batch_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, candidate_id) DO NOTHING`,
  ).bind(uid, r.id, kind, r.score, JSON.stringify(r.breakdown), JSON.stringify(r.sharedTags), JSON.stringify(r.looksMatched ?? []), date, ctx.now.toISOString())));
}

/**
 * Karencja nowych kont (4.12.2026: przełącznik w panelu, ustawienie `karencja` = `wlaczona`): przez LAUNCH_GRACE_MS
 * od założenia konta Nexo nikomu tej osoby nie proponuje. Na czas testów domyślnie wyłączona.
 */
async function graceOn(ctx: Ctx): Promise<boolean> {
  const c = ctx as Ctx & { karencja?: boolean };
  if (c.karencja === undefined) c.karencja = (await setting(ctx.env.DB, 'karencja')) === 'wlaczona';
  return c.karencja;
}
async function candidatesFor(ctx: Ctx, pool: PoolEntry[]): Promise<PoolEntry[]> {
  const awake = pool.filter((p) => !p.onBreak);
  if (!(await graceOn(ctx))) return awake;
  return awake.filter((p) => isVisibleAsCandidate(p.person, ctx.now, LAUNCH_GRACE_MS));
}

/**
 * Dokłada do „Oczekujących” najwyżej jedną osobę naraz (do PENDING_CAP): pierwszą od razu, drugą
 * SECOND_SUGGESTION_MIN po pierwszej, każdą kolejną NEXT_SUGGESTION_MIN po poprzedniej. Bez limitu dziennego (4.12.2026):
 * brak reakcji („tak”/„nie”) = brak zainteresowania, więc przy PENDING_CAP czekających Nexo przestaje dokładać,
 * a każda decyzja zwalnia miejsce. Ta sama reguła dla nowych i dawnych kont. Zwraca liczbę nowych propozycji.
 */
async function topUp(ctx: Ctx, me: PoolEntry, pool: PoolEntry[]): Promise<number> {
  const db = ctx.env.DB;
  const uid = me.person.id;
  const pending = await db.prepare("SELECT COUNT(*) AS n FROM suggestions WHERE user_id = ? AND kind = 'daily' AND status = 'pending'").bind(uid).first<{ n: number }>();
  if (PENDING_CAP - (pending?.n ?? 0) <= 0) return 0;
  const sofar = await db.prepare("SELECT COUNT(*) AS n, MAX(created_at) AS last FROM suggestions WHERE user_id = ? AND kind = 'daily'").bind(uid).first<{ n: number; last: string | null }>();
  if (sofar?.n && sofar.last) {
    const wait = (sofar.n === 1 ? SECOND_SUGGESTION_MIN : NEXT_SUGGESTION_MIN) * 60000;
    if (ctx.now.getTime() - new Date(sofar.last).getTime() < wait) return 0;
  }
  const free = 1;
  const excluded = await excludedIds(db, uid);
  const { results: existing } = await db.prepare('SELECT candidate_id FROM suggestions WHERE user_id = ?').bind(uid).all<{ candidate_id: string }>();
  for (const e of existing) excluded.add(e.candidate_id);
  const ranked = rankCandidates(me.person, me.model, await candidatesFor(ctx, pool), { excluded, limit: free, minScore: MIN_SCORE, now: ctx.now });
  await insertSuggestions(ctx, uid, 'daily', ranked);
  return ranked.length;
}

/** Powiadomienia (Expo Push – tylko aplikacje na telefon). */
/** Powiadomienia po hiszpańsku (4.12.2026) – kluczem polski tekst, jak w słowniku aplikacji. */
export const PUSH_ES: Record<string, string> = {
  'Nexo znalazł nowe osoby, które mają podobnie.': 'Nexo ha encontrado nuevas personas parecidas a ti.',
  'Nowe dopasowanie! ✨': '¡Nuevo match! ✨',
  'Ktoś, kto ma podobnie, też Cię zatwierdził. Napisz pierwszą wiadomość.': 'Alguien parecido a ti también te ha aprobado. Escribe el primer mensaje.',
  'Nowa wiadomość.': 'Nuevo mensaje.',
  'Ktoś proponuje przejście na inną aplikację. Potwierdź w rozmowie.': 'Alguien propone pasar a otra aplicación. Confírmalo en la conversación.',
  // 8.12.2026
  'Nowa wiadomość głosowa.': 'Nuevo mensaje de voz.',
  'Pytanie dnia czeka na Twoją odpowiedź.': 'La pregunta del día espera tu respuesta.',
  'Ktoś czeka na Twoją odpowiedź. 💬': 'Alguien espera tu respuesta. 💬',
  'Wasze dopasowanie czeka na pierwszą wiadomość. 💬': 'Vuestro match espera el primer mensaje. 💬',
  'Jak poszło spotkanie? Daj znać, że wszystko OK.': '¿Qué tal el encuentro? Avísanos de que todo va bien.',
  // 10.12.2026
  'Ktoś zakończył z Tobą rozmowę – z szacunkiem, kilkoma miłymi słowami.': 'Alguien ha cerrado la conversación contigo, con respeto y unas palabras amables.',
};

/** Tekst powiadomienia w języku osoby (brak tłumaczenia = polski). */
export const pushText = (pl: string, lang: string | null | undefined) => (lang === 'es' ? PUSH_ES[pl] ?? pl : pl);

/** Zapamiętuje język aplikacji osoby z nagłówka X-Nexo-Lang (tylko gdy się zmienił). */
async function rememberLang(ctx: Ctx, uid: string, current: unknown) {
  const lang = ctx.request.headers.get('X-Nexo-Lang');
  if ((lang === 'pl' || lang === 'es') && lang !== current) await ctx.env.DB.prepare('UPDATE profiles SET lang = ? WHERE id = ?').bind(lang, uid).run();
}

async function sendPush(ctx: Ctx, userIds: string[], title: string, text: string, data: Record<string, unknown> = {}) {
  if (!userIds.length) return;
  const { results } = await ctx.env.DB.prepare(`SELECT t.token, p.lang FROM push_tokens t LEFT JOIN profiles p ON p.id = t.user_id WHERE t.user_id IN (${userIds.map(() => '?').join(',')})`).bind(...userIds).all<{ token: string; lang: string | null }>();
  const messages = results.filter((t) => t.token.startsWith('ExponentPushToken')).map((t) => ({ to: t.token, title: pushText(title, t.lang), body: pushText(text, t.lang), data, sound: 'default' }));
  for (let i = 0; i < messages.length; i += 100) {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(messages.slice(i, i + 100)),
    }).catch(() => undefined);
  }
}

/** Zamiast crona: przy ruchu na stronie najwyżej co 5 minut dokładamy propozycje (po jednej, patrz topUp) i sprzątamy. */
export async function sweep(ctx: Ctx, force = false): Promise<{ users: number; withNew: number } | null> {
  const db = ctx.env.DB;
  const last = Number((await setting(db, 'ostatni_przeglad')) ?? 0);
  if (!force && ctx.now.getTime() - last < SWEEP_EVERY_MIN * 60000) return null;
  await setSetting(db, 'ostatni_przeglad', String(ctx.now.getTime()));
  const cutoff = warsawDate(new Date(ctx.now.getTime() - EXPIRE_DAYS * 864e5));
  await db.batch([
    db.prepare("DELETE FROM suggestions WHERE kind = 'daily' AND status = 'pending' AND batch_date < ?").bind(cutoff),
    db.prepare('DELETE FROM proby WHERE czas < ?').bind(Math.floor(ctx.now.getTime() / 1000) - 86400),
  ]);
  const pool = await loadPool(ctx);
  const gotNew: string[] = [];
  for (const me of pool) if (!me.onBreak && (await topUp(ctx, me, pool)) > 0) gotNew.push(me.person.id);
  const since = new Date(ctx.now.getTime() - PUSH_EVERY_HOURS * 36e5).toISOString();
  const notify: string[] = [];
  for (const id of gotNew) {
    const r = await db.prepare('SELECT last_suggestion_push_at AS t FROM profile_private WHERE user_id = ?').bind(id).first<{ t: string | null }>();
    if (!r?.t || r.t < since) notify.push(id);
  }
  if (notify.length) {
    await sendPush(ctx, notify, 'Nexo', 'Nexo znalazł nowe osoby, które mają podobnie.', { screen: 'pending' });
    await db.batch(notify.map((id) => db.prepare('UPDATE profile_private SET last_suggestion_push_at = ? WHERE user_id = ?').bind(ctx.now.toISOString(), id)));
  }
  await nudgeQuiet(ctx);
  await askAfterDates(ctx);
  await weeklySummary(ctx, pool);
  await db.prepare('DELETE FROM client_errors WHERE created_at < ?').bind(new Date(ctx.now.getTime() - ERRORS_KEEP_DAYS * 864e5).toISOString()).run();
  return { users: pool.length, withNew: gotNew.length };
}

/**
 * Przypomnienie o cichej rozmowie (8.12.2026): po QUIET_DAYS bez wiadomości raz na ciszę – osobie, na której odpowiedź
 * ktoś czeka, a gdy nikt nie napisał, obu osobom. Dłuższej ciszy niż QUIET_MAX_DAYS nie ruszamy.
 */
async function nudgeQuiet(ctx: Ctx) {
  const db = ctx.env.DB;
  const now = ctx.now.getTime();
  const { results } = await db.prepare(`SELECT m.id, m.user_a, m.user_b, m.created_at, m.nudged_at,
      (SELECT sender_id FROM messages WHERE match_id = m.id AND hidden = 0 ORDER BY id DESC LIMIT 1) AS last_sender,
      (SELECT created_at FROM messages WHERE match_id = m.id AND hidden = 0 ORDER BY id DESC LIMIT 1) AS last_at
    FROM matches m WHERE m.status <> 'closed' AND m.found_confirmed_at IS NULL AND m.created_at > ?`)
    .bind(new Date(now - QUIET_MAX_DAYS * 864e5).toISOString())
    .all<{ id: string; user_a: string; user_b: string; created_at: string; nudged_at: string | null; last_sender: string | null; last_at: string | null }>();
  for (const m of results) {
    const since = m.last_at ?? m.created_at;
    const age = now - Date.parse(since);
    if (age < QUIET_DAYS * 864e5 || age > QUIET_MAX_DAYS * 864e5 || (m.nudged_at && m.nudged_at >= since)) continue;
    if (await isBlockedBetween(db, m.user_a, m.user_b)) continue;
    await db.prepare('UPDATE matches SET nudged_at = ? WHERE id = ?').bind(ctx.now.toISOString(), m.id).run();
    if (m.last_sender) await sendPush(ctx, [m.last_sender === m.user_a ? m.user_b : m.user_a], 'Nexo', 'Ktoś czeka na Twoją odpowiedź. 💬', { screen: 'spark', matchId: m.id });
    else await sendPush(ctx, [m.user_a, m.user_b], 'Nexo', 'Wasze dopasowanie czeka na pierwszą wiadomość. 💬', { screen: 'spark', matchId: m.id });
  }
}

/**
 * Podsumowanie tygodnia (10.12.2026): w niedzielę od 18:00 (czas polski) jedno powiadomienie na osobę, najwyżej raz na 6 dni –
 * ile osób czeka w Oczekujących, ile nowych dopasowań w tym tygodniu i na ile procent Nexo zna już typ. Bez osób na przerwie
 * i bez tych, którym nie ma czego pokazać (nic nie czeka, brak nowych dopasowań).
 */
export const WEEKLY_HOUR = 18;
export function weeklyText(lang: string | null | undefined, x: { pending: number; matches: number; pct: number }): string {
  const es = lang === 'es';
  const parts: string[] = [];
  if (x.pending > 0) parts.push(es ? `${x.pending} ${x.pending === 1 ? 'persona te espera' : 'personas te esperan'} en Pendientes` : `W Oczekujących ${plural(x.pending, 'czeka 1 osoba', `czekają ${x.pending} osoby`, `czeka ${x.pending} osób`)}`);
  if (x.matches > 0) parts.push(es ? `${x.matches} ${x.matches === 1 ? 'match nuevo' : 'matches nuevos'} esta semana` : `${x.matches} ${plural(x.matches, 'nowe dopasowanie', 'nowe dopasowania', 'nowych dopasowań')} w tym tygodniu`);
  parts.push(es ? `Nexo conoce tu tipo al ${x.pct}%` : `Nexo zna Twój typ w ${x.pct}%`);
  return `${parts.join(' · ')}.`;
}
function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10, h = n % 100;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}
async function weeklySummary(ctx: Ctx, pool: PoolEntry[]) {
  const db = ctx.env.DB;
  const local = new Date(ctx.now.toLocaleString('en-US', { timeZone: 'Europe/Warsaw' }));
  if (local.getDay() !== 0 || local.getHours() < WEEKLY_HOUR) return;
  const since = new Date(ctx.now.getTime() - 6 * 864e5).toISOString();
  const weekAgo = new Date(ctx.now.getTime() - 7 * 864e5).toISOString();
  for (const me of pool) {
    if (me.onBreak) continue;
    const uid = me.person.id;
    const r = await db.prepare('SELECT pp.last_weekly_push_at AS t, p.lang FROM profile_private pp JOIN profiles p ON p.id = pp.user_id WHERE pp.user_id = ?').bind(uid).first<{ t: string | null; lang: string | null }>();
    if (r?.t && r.t > since) continue;
    if (!(await db.prepare('SELECT 1 FROM push_tokens WHERE user_id = ? LIMIT 1').bind(uid).first())) continue;
    const pending = (await db.prepare("SELECT COUNT(*) AS n FROM suggestions WHERE user_id = ? AND kind = 'daily' AND status = 'pending'").bind(uid).first<{ n: number }>())?.n ?? 0;
    const matches = (await db.prepare('SELECT COUNT(*) AS n FROM matches WHERE (user_a = ? OR user_b = ?) AND created_at >= ?').bind(uid, uid, weekAgo).first<{ n: number }>())?.n ?? 0;
    await db.prepare('UPDATE profile_private SET last_weekly_push_at = ? WHERE user_id = ?').bind(ctx.now.toISOString(), uid).run();
    if (!pending && !matches) continue;
    const pct = Math.round(me.model.confidence * 100);
    await sendPushRaw(ctx, uid, r?.lang === 'es' ? 'Tu semana en Nexo' : 'Twój tydzień w Nexo', weeklyText(r?.lang, { pending, matches, pct }), { screen: pending ? 'pending' : 'sparks' });
  }
}
/** Powiadomienie z gotowym tekstem (już w języku osoby – bez tłumaczenia przez PUSH_ES). */
async function sendPushRaw(ctx: Ctx, uid: string, title: string, text: string, data: Record<string, unknown>) {
  const { results } = await ctx.env.DB.prepare('SELECT token FROM push_tokens WHERE user_id = ?').bind(uid).all<{ token: string }>();
  const messages = results.filter((t) => t.token.startsWith('ExponentPushToken')).map((t) => ({ to: t.token, title, body: text, data, sound: 'default' }));
  if (!messages.length) return;
  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(messages),
  }).catch(() => undefined);
}

/** „Wszystko OK?” po randce: DATE_CHECK_HOURS po umówionej godzinie jedno powiadomienie (pytanie czeka też w aplikacji). */
async function askAfterDates(ctx: Ctx) {
  const db = ctx.env.DB;
  const { results } = await db.prepare('SELECT id, user_id, match_id FROM date_plans WHERE answer IS NULL AND pushed = 0 AND at <= ?')
    .bind(new Date(ctx.now.getTime() - DATE_CHECK_HOURS * 36e5).toISOString()).all<{ id: number; user_id: string; match_id: string }>();
  for (const p of results) {
    await db.prepare('UPDATE date_plans SET pushed = 1 WHERE id = ?').bind(p.id).run();
    await sendPush(ctx, [p.user_id], 'Nexo', 'Jak poszło spotkanie? Daj znać, że wszystko OK.', { screen: 'spark', matchId: p.match_id });
  }
}

// ---------------------------------------------------------------------------
// Karty osób
// ---------------------------------------------------------------------------

interface SuggestionRow { candidate_id: string; score: number; breakdown: string; shared_tags: string; looks_matched?: string | null }

async function cardsFor(ctx: Ctx, rows: SuggestionRow[], uid?: string) {
  const cards = [];
  // Mapa podobieństwa: kształt własny raz, kształt osoby przy każdej karcie (zaokrąglony).
  const answersOf = async (id: string) => (await ctx.env.DB.prepare('SELECT answers FROM quiz_responses WHERE user_id = ?').bind(id).first<{ answers: string }>())?.answers;
  const mine = uid ? shapeFromAnswers(parseJson(await answersOf(uid), null)) : null;
  const shapePair = async (me: number[] | null, id: string) => {
    const them = me ? shapeFromAnswers(parseJson(await answersOf(id), null)) : null;
    return me && them ? { me, them } : undefined;
  };
  for (const r of rows) {
    const p = await ctx.env.DB.prepare('SELECT p.id, p.display_name, p.bio, p.city, p.photo_key, p.photo_keys, p.verified, p.prompts, pp.birthdate FROM profiles p JOIN profile_private pp ON pp.user_id = p.id WHERE p.id = ?')
      .bind(r.candidate_id).first<{ id: string; display_name: string | null; bio: string | null; city: string | null; photo_key: string | null; photo_keys: string | null; verified: number | null; prompts: string | null; birthdate: string }>();
    if (!p) continue;
    cards.push({
      id: p.id, name: p.display_name ?? '—', age: ageOn(p.birthdate, ctx.now), bio: p.bio, city: p.city,
      photoUrl: await photoUrl(ctx, p.id, p.photo_key), photos: await photoUrls(ctx, p.id, p), score: r.score, breakdown: JSON.parse(r.breakdown), sharedTags: JSON.parse(r.shared_tags), looksMatched: parseJson<string[]>(r.looks_matched, []),
      verified: !!p.verified, prompts: cleanPrompts(parseJson(p.prompts, [])),
      shape: await shapePair(mine, p.id),
      respectful: await respectfulOf(ctx.env.DB, p.id, ctx.now),
    });
  }
  return cards;
}
async function suggestionCards(ctx: Ctx, uid: string, kind: 'daily' | 'discover') {
  const { results } = await ctx.env.DB.prepare(
    `SELECT s.candidate_id, s.score, s.breakdown, s.shared_tags, s.looks_matched FROM suggestions s
     WHERE s.user_id = ? AND s.kind = ? AND s.status = 'pending'
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = s.user_id AND b.blocked_id = s.candidate_id) OR (b.blocker_id = s.candidate_id AND b.blocked_id = s.user_id))
       AND NOT EXISTS (SELECT 1 FROM profiles x WHERE x.id = s.candidate_id AND x.on_break = 1)
     ORDER BY s.score DESC`,
  ).bind(uid, kind).all<SuggestionRow>();
  return cardsFor(ctx, results, uid);
}

// ---------------------------------------------------------------------------
// Konto
// ---------------------------------------------------------------------------

async function deleteUser(ctx: Ctx, uid: string, reason: 'self' | 'found_each_other') {
  const db = ctx.env.DB;
  const p = await db.prepare('SELECT photo_key, photo_keys FROM profiles WHERE id = ?').bind(uid).first<{ photo_key: string | null; photo_keys: string | null }>();
  const keys = p ? allPhotoKeys(p) : [];
  if (keys.length && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(keys).catch(() => undefined);
  const v = await db.prepare('SELECT selfie_key FROM verifications WHERE user_id = ?').bind(uid).first<{ selfie_key: string | null }>();
  if (v?.selfie_key && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(v.selfie_key).catch(() => undefined);
  const { results: ms } = await db.prepare('SELECT id FROM matches WHERE user_a = ? OR user_b = ?').bind(uid, uid).all<{ id: string }>();
  // 8.12.2026: nagrania głosowe z rozmów tej osoby (obie strony – rozmowa znika razem z kontem)
  for (const m of ms) {
    const { results: audio } = await db.prepare('SELECT audio_key FROM messages WHERE match_id = ? AND audio_key IS NOT NULL').bind(m.id).all<{ audio_key: string }>();
    if (audio.length && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(audio.map((a) => a.audio_key)).catch(() => undefined);
  }
  const stmts = [
    ...USER_TABLES.map(([t, c]) => db.prepare(`DELETE FROM ${t} WHERE ${c} = ?`).bind(uid)),
    ...ms.flatMap((m) => [
      db.prepare('DELETE FROM message_reactions WHERE message_id IN (SELECT id FROM messages WHERE match_id = ?)').bind(m.id),
      db.prepare('DELETE FROM pair_answers WHERE match_id = ?').bind(m.id),
      db.prepare('DELETE FROM date_plans WHERE match_id = ?').bind(m.id),
      db.prepare('DELETE FROM messages WHERE match_id = ?').bind(m.id),
    ]),
    db.prepare('DELETE FROM matches WHERE user_a = ? OR user_b = ?').bind(uid, uid),
    db.prepare('UPDATE reports SET reporter_id = NULL WHERE reporter_id = ?').bind(uid),
    db.prepare('UPDATE feedback SET user_id = NULL WHERE user_id = ?').bind(uid),
    db.prepare('DELETE FROM profiles WHERE id = ?').bind(uid),
    db.prepare('INSERT INTO deletion_log (reason, deleted_at) VALUES (?, ?)').bind(reason, ctx.now.toISOString()),
  ];
  await db.batch(stmts);
}

const routes: [string, RegExp, Handler][] = [];
const route = (method: string, path: string, h: Handler) => routes.push([method, new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`), h]);

// Nowe konto: osobisty kod (pokazany raz) + sesja. 5 kont na godzinę z jednego adresu.
/** Rejestracja: domyślnie zamknięta (testy – konto tylko z kodem dostępu); otwiera ją przełącznik w panelu. */
async function registrationOpen(db: D1Database): Promise<boolean> {
  return (await setting(db, 'rejestracja')) === 'otwarta';
}
route('GET', '/api/rejestracja', async (ctx) => json({ open: await registrationOpen(ctx.env.DB) }));

/** Strona wyłączona przez programistę (przełącznik w panelu): działa tylko panel i ten adres. */
async function siteOffline(db: D1Database): Promise<boolean> {
  return (await setting(db, 'strona')) === 'wylaczona';
}
/**
 * Co działa przy wyłączonej stronie: panel (z podglądem zdjęć przez podpisane adresy), stan strony i rejestracji,
 * a także zapisy do testów – nabór, czat testera i zgłoszenia problemów (prośba właściciela 29.11.2026).
 */
const offlineAllowed = (method: string, path: string) =>
  path.startsWith('/api/panel/') || path === '/api/status' || path === '/api/blad' ||
  path === '/api/testy' || path.startsWith('/api/tester/') || path.startsWith('/api/push/') || path === '/api/zgloszenie' || /^\/api\/zgloszenie\/[^/]+\/zdjecie$/.test(path) ||
  (method === 'GET' && (path === '/api/rejestracja' || path.startsWith('/api/zdjecie/') || path === '/api/zgloszenie-zdjecie'));
route('GET', '/api/status', async (ctx) => json({ wylaczona: await siteOffline(ctx.env.DB) }));

route('POST', '/api/konto/nowe', async (ctx) => {
  const db = ctx.env.DB;
  const ip = clientIp(ctx.request);
  if (await tooMany(db, ip, 'nowe-konto', 5, 3600, ctx.now)) fail('NEXO_LIMIT', 429);
  // Zamknięte testy: przy zamkniętej rejestracji konto tylko z kodem dostępu – wspólnym kodem testerów z panelu
  // (wielokrotny, 3.12.2026) albo dawnym jednorazowym kodem dla jednej osoby.
  let accessId: number | null = null;
  let via: string | null = null;
  if (!(await registrationOpen(db))) {
    if (await tooMany(db, ip, 'kod-dostepu', 8, 900, ctx.now)) fail('NEXO_LIMIT', 429);
    const norm = normalizeAccessCode(String((await body<{ access?: string }>(ctx.request)).access ?? ''));
    if (!norm) fail('NEXO_ACCESS_REQUIRED', 403);
    const shared = await setting(db, 'kod_testow');
    if (shared && (await equal(norm, shared))) via = 'wspolny';
    else {
      const row = await db.prepare('SELECT id FROM access_codes WHERE code_hash = ? AND used_at IS NULL AND revoked_at IS NULL')
        .bind(await hmac(ctx.env.CODE_PEPPER, `d:${norm}`)).first<{ id: number }>();
      if (!row) {
        await recordAttempt(db, ip, 'kod-dostepu', ctx.now);
        fail('NEXO_ACCESS_INVALID', 403);
      }
      accessId = row!.id;
      via = 'osobisty';
    }
  }
  await recordAttempt(db, ip, 'nowe-konto', ctx.now);
  // zapis do testów na tym urządzeniu (przepustka z /testy) → w panelu widać, że ta osoba ma konto
  const testerId = await testerFromToken(ctx);
  const id = crypto.randomUUID();
  const code = newAccountCode();
  const t = ctx.now.toISOString();
  await db.batch([
    db.prepare('INSERT INTO profiles (id, code_hash, joined_via, tester_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, await codeHash(ctx, code), via, testerId, t, t),
    ...(testerId !== null ? [db.prepare("UPDATE testers SET status = 'aktywny' WHERE id = ?").bind(testerId)] : []),
    ...(accessId !== null ? [
      db.prepare('UPDATE access_codes SET used_at = ? WHERE id = ? AND used_at IS NULL').bind(t, accessId),
      // kod wysłany osobie z zapisów → ta osoba jest już aktywnym testerem
      db.prepare("UPDATE testers SET status = 'aktywny' WHERE id = (SELECT tester_id FROM access_codes WHERE id = ?)").bind(accessId),
    ] : []),
  ]);
  return json({ code, token: await newSession(ctx, id) });
});

// Logowanie kodem konta. 8 błędnych kodów z jednego adresu = 15 minut blokady.
route('POST', '/api/konto/wejdz', async (ctx) => {
  const db = ctx.env.DB;
  const ip = clientIp(ctx.request);
  if (await tooMany(db, ip, 'logowanie', 8, 900, ctx.now)) fail('NEXO_LIMIT', 429);
  const { code } = await body<{ code?: string }>(ctx.request);
  const norm = normalizeCode(String(code ?? ''));
  const user = norm ? await db.prepare('SELECT id FROM profiles WHERE code_hash = ?').bind(await codeHash(ctx, norm)).first<{ id: string }>() : null;
  if (!user) {
    await recordAttempt(db, ip, 'logowanie', ctx.now);
    fail('NEXO_INVALID_CODE', 401);
  }
  return json({ token: await newSession(ctx, user!.id) });
});

route('POST', '/api/konto/wyjdz', async (ctx) => {
  const auth = ctx.request.headers.get('Authorization') ?? '';
  if (auth.startsWith('Bearer ')) await ctx.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hmac(ctx.env.CODE_PEPPER, `s:${auth.slice(7).trim()}`)).run();
  return json({ ok: true });
});

// Nowy kod konta (np. gdy ktoś poznał stary). Wylogowuje pozostałe urządzenia.
route('POST', '/api/konto/nowy-kod', async (ctx) => {
  const uid = await requireUser(ctx);
  const code = newAccountCode();
  const token = randomToken();
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('UPDATE profiles SET code_hash = ? WHERE id = ?').bind(await codeHash(ctx, code), uid),
    ctx.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
    ctx.env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)').bind(await hmac(ctx.env.CODE_PEPPER, `s:${token}`), uid, ctx.now.toISOString()),
  ]);
  return json({ code, token });
});

route('POST', '/api/konto/usun', async (ctx) => {
  await deleteUser(ctx, await requireUser(ctx), 'self');
  return json({ ok: true });
});

route('GET', '/api/ja', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const p = await db.prepare(
    `SELECT p.*, pp.birthdate, pp.min_age, pp.max_age, q.answers, q.tags, q.version AS quiz_version, pm.model,
       (SELECT COUNT(*) FROM training_swipes t WHERE t.user_id = p.id) AS training_count
     FROM profiles p LEFT JOIN profile_private pp ON pp.user_id = p.id LEFT JOIN quiz_responses q ON q.user_id = p.id
     LEFT JOIN preference_models pm ON pm.user_id = p.id WHERE p.id = ?`,
  ).bind(uid).first<Record<string, string | number | null>>();
  if (!p) fail('NEXO_AUTH_REQUIRED', 401);
  await rememberLang(ctx, uid, p!.lang);
  const s = await db.prepare('SELECT gender_enc, seeking_enc FROM sensitive_attributes WHERE user_id = ?').bind(uid).first<{ gender_enc: string; seeking_enc: string }>();
  const model = parseJson<PreferenceModel | null>(p!.model as string | null, null);
  const lk = await db.prepare('SELECT own, likes FROM looks WHERE user_id = ?').bind(uid).first<{ own: string; likes: string }>();
  const confidence = combinedConfidence(model?.confidence ?? 0, cleanLooks(parseJson(lk?.own, {})), cleanLookPrefs(parseJson(lk?.likes, {})));
  // „Twój typ się zmienia” (10.12.2026): pierwszy stan typu w każdym miesiącu (czas polski) zostaje zapisany,
  // aplikacja porównuje obecny typ z ostatnim zapisem z wcześniejszego miesiąca.
  const month = warsawDate(ctx.now).slice(0, 7);
  if (model) {
    await db.prepare('INSERT INTO type_snapshots (user_id, month, target, confidence, liked_tags, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, month) DO NOTHING')
      .bind(uid, month, JSON.stringify(model.target), confidence, JSON.stringify(model.likedTags), ctx.now.toISOString()).run();
  }
  const prev = await db.prepare('SELECT month, target, confidence, liked_tags FROM type_snapshots WHERE user_id = ? AND month < ? ORDER BY month DESC LIMIT 1')
    .bind(uid, month).first<{ month: string; target: string; confidence: number; liked_tags: string }>();
  return json({
    typePrev: prev ? { month: prev.month, target: parseJson<number[]>(prev.target, []), likedTags: parseJson<string[]>(prev.liked_tags, []), confidence: prev.confidence } : null,
    // Przy odczycie też czyścimy – usunięte odpowiedzi (np. „farbowane” włosy, 30.11.2026) znikają ze starych zapisów.
    looks: cleanLooks(parseJson(lk?.own, {})), lookPrefs: cleanLookPrefs(parseJson(lk?.likes, {})),
    id: uid,
    displayName: p!.display_name, bio: p!.bio, city: p!.city, photoUrl: await photoUrl(ctx, uid, p!.photo_key as string | null), photos: await photoUrls(ctx, uid, p!),
    status: p!.status, onboardingStep: p!.onboarding_step, birthdate: p!.birthdate ?? null,
    minAge: p!.min_age ?? 18, maxAge: Math.min(Number(p!.max_age ?? 35), 35),
    gender: s ? await decrypt(ctx.env.ATTR_KEY, s.gender_enc) : null,
    seeking: s ? (await decrypt(ctx.env.ATTR_KEY, s.seeking_enc)).split(',') : [],
    answers: parseJson(p!.answers as string | null, null), tags: parseJson(p!.tags as string | null, []),
    // Odpowiedzi na wcześniejszą wersję pytań – aplikacja prosi o quiz jeszcze raz (nowe pytania 4.12.2026).
    quizOutdated: p!.answers != null && Number(p!.quiz_version ?? 1) < QUIZ_VERSION,
    // Znajomość typu: decyzje + wypełniony gust (combinedConfidence).
    target: model?.target ?? null, likedTags: model?.likedTags ?? [], confidence, samples: model?.samples ?? 0,
    trainingCount: Number(p!.training_count ?? 0),
    verified: !!p!.verified,
    prompts: cleanPrompts(parseJson(p!.prompts as string | null, [])),
    onBreak: !!p!.on_break,
  });
});

// Pytania w profilu (10.12.2026): do 3 krótkich odpowiedzi, widoczne na karcie osoby.
route('POST', '/api/pytania-profilu', async (ctx) => {
  const uid = await requireUser(ctx);
  const prompts = cleanPrompts((await body<{ prompts?: unknown }>(ctx.request)).prompts);
  // Te same słowa co na czacie – obraźliwa odpowiedź nie trafia na kartę.
  if (prompts.some((x) => detectAbuse(x.a, MODERATION_TERMS).flagged)) fail('NEXO_INVALID_PROMPT');
  await ctx.env.DB.prepare('UPDATE profiles SET prompts = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(prompts), ctx.now.toISOString(), uid).run();
  return json({ ok: true, prompts });
});

// Tryb przerwy (10.12.2026): osoba znika z propozycji innych i sama nie dostaje nowych; rozmowy zostają.
route('POST', '/api/przerwa', async (ctx) => {
  const uid = await requireUser(ctx);
  const on = !!(await body<{ on?: boolean }>(ctx.request)).on;
  await ctx.env.DB.prepare('UPDATE profiles SET on_break = ? WHERE id = ?').bind(on ? 1 : 0, uid).run();
  return json({ ok: true, onBreak: on });
});

/**
 * „Pobierz moje dane” (10.12.2026, RODO art. 15 i 20): wszystko, co osoba podała i zrobiła w Nexo, w jednym pliku JSON.
 * Z rozmów tylko własne wiadomości (cudze to dane drugiej osoby); inne osoby tylko z imieniem.
 */
route('GET', '/api/moje-dane', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const all = async <T>(sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).all<T>()).results;
  const p = await db.prepare('SELECT * FROM profiles WHERE id = ?').bind(uid).first<Record<string, string | number | null>>();
  if (!p) fail('NEXO_AUTH_REQUIRED', 401);
  const pp = await db.prepare('SELECT birthdate, min_age, max_age FROM profile_private WHERE user_id = ?').bind(uid).first<{ birthdate: string; min_age: number; max_age: number }>();
  const sa = await db.prepare('SELECT gender_enc, seeking_enc FROM sensitive_attributes WHERE user_id = ?').bind(uid).first<{ gender_enc: string; seeking_enc: string }>();
  const quiz = await db.prepare('SELECT answers, tags, version, updated_at FROM quiz_responses WHERE user_id = ?').bind(uid).first<{ answers: string; tags: string; version: number; updated_at: string }>();
  const lk = await db.prepare('SELECT own, likes, updated_at FROM looks WHERE user_id = ?').bind(uid).first<{ own: string; likes: string; updated_at: string }>();
  const nameOf = async (id: string) => (await db.prepare('SELECT display_name FROM profiles WHERE id = ?').bind(id).first<{ display_name: string | null }>())?.display_name ?? null;
  const matches = await all<{ id: string; user_a: string; user_b: string; created_at: string; found_app: string | null; found_confirmed_at: string | null }>(
    'SELECT id, user_a, user_b, created_at, found_app, found_confirmed_at FROM matches WHERE user_a = ? OR user_b = ? ORDER BY created_at', uid, uid);
  const conversations = [];
  for (const m of matches) {
    const other = m.user_a === uid ? m.user_b : m.user_a;
    conversations.push({
      z: await nameOf(other), od: m.created_at, przejscie: m.found_app ? { aplikacja: m.found_app, potwierdzone: m.found_confirmed_at } : null,
      mojeWiadomosci: (await all<{ body: string; kind: string | null; created_at: string; hidden: number }>(
        'SELECT body, kind, created_at, hidden FROM messages WHERE match_id = ? AND sender_id = ? ORDER BY id', m.id, uid))
        .map((x) => ({ tresc: x.kind === 'voice' ? '(wiadomość głosowa)' : x.body, wyslano: x.created_at, ukryta: !!x.hidden })),
      mojePytaniaDnia: await all('SELECT day AS dzien, question AS pytanie, answer AS odpowiedz FROM pair_answers WHERE match_id = ? AND user_id = ?', m.id, uid),
      mojePlanySpotkan: await all('SELECT place AS miejsce, at AS kiedy, answer AS odpowiedz FROM date_plans WHERE match_id = ? AND user_id = ?', m.id, uid),
    });
  }
  const decisions = [];
  for (const d of await all<{ target_id: string; decision: string; source: string; created_at: string }>('SELECT target_id, decision, source, created_at FROM decisions WHERE actor_id = ? ORDER BY created_at', uid)) {
    decisions.push({ osoba: await nameOf(d.target_id), decyzja: d.decision === 'approve' ? 'tak' : 'nie', skad: d.source, kiedy: d.created_at });
  }
  const reports = [];
  for (const r of await all<{ reported_id: string; reason: string; details: string | null; created_at: string }>('SELECT reported_id, reason, details, created_at FROM reports WHERE reporter_id = ?', uid)) {
    reports.push({ osoba: await nameOf(r.reported_id), powod: r.reason, szczegoly: r.details, kiedy: r.created_at });
  }
  return json({
    opis: 'Twoje dane w Nexo (RODO art. 15 i 20). Z rozmów tylko Twoje wiadomości – wiadomości drugiej osoby są jej danymi.',
    pobrano: ctx.now.toISOString(),
    konto: {
      id: uid, imie: p!.display_name, opis: p!.bio, miasto: p!.city, jezyk: p!.lang, zalozone: p!.created_at, stan: p!.status,
      zweryfikowaneZdjecie: !!p!.verified, przerwa: !!p!.on_break, zdjecie: await photoUrl(ctx, uid, p!.photo_key as string | null), zdjecia: (await photoUrls(ctx, uid, p!)) ?? [],
      dataUrodzenia: pp?.birthdate ?? null, szukanyWiek: pp ? { od: pp.min_age, do: pp.max_age } : null,
      plec: sa ? await decrypt(ctx.env.ATTR_KEY, sa.gender_enc) : null,
      kogoSzukasz: sa ? (await decrypt(ctx.env.ATTR_KEY, sa.seeking_enc)).split(',') : [],
      pytaniaWProfilu: cleanPrompts(parseJson(p!.prompts as string | null, [])),
    },
    quiz: quiz ? { odpowiedzi: parseJson(quiz.answers, []), zainteresowania: parseJson(quiz.tags, []), wersja: quiz.version, zapisano: quiz.updated_at } : null,
    gust: lk ? { ja: parseJson(lk.own, {}), podobaMiSie: parseJson(lk.likes, {}), zapisano: lk.updated_at } : null,
    zgody: await all('SELECT kind AS rodzaj, version AS wersja, granted_at AS udzielona, withdrawn_at AS wycofana FROM consents WHERE user_id = ? ORDER BY granted_at', uid),
    treningNaProfilachPrzykladowych: (await all<{ profile_id: string; liked: number; created_at: string }>('SELECT profile_id, liked, created_at FROM training_swipes WHERE user_id = ?', uid))
      .map((x) => ({ profil: x.profile_id, podobaSie: !!x.liked, kiedy: x.created_at })),
    decyzje: decisions,
    rozmowy: conversations,
    mojeZgloszeniaOsob: reports,
    zgloszeniaBledowIPomyslow: await all('SELECT kind AS rodzaj, message AS tresc, created_at AS kiedy FROM feedback WHERE user_id = ?', uid),
  });
});

route('POST', '/api/wiek', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ birthdate?: string; specialCategory?: boolean; ageDeclaration?: boolean; version?: string }>(ctx.request);
  const bd = String(b.birthdate ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bd) || isNaN(Date.parse(bd)) || bd > warsawDate(ctx.now)) fail('NEXO_INVALID_BIRTHDATE');
  const age = ageOn(bd, ctx.now);
  if (age < 18) fail('NEXO_UNDERAGE');
  if (age > 35) fail('NEXO_TOO_OLD');
  if (!b.ageDeclaration || !b.specialCategory) fail('NEXO_CONSENT_REQUIRED');
  const version = String(b.version ?? 'szkic');
  const t = ctx.now.toISOString();
  await db.batch([
    db.prepare('INSERT INTO profile_private (user_id, birthdate) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET birthdate = excluded.birthdate').bind(uid, bd),
    db.prepare("UPDATE consents SET withdrawn_at = ? WHERE user_id = ? AND withdrawn_at IS NULL AND kind IN ('terms', 'privacy', 'special_category', 'age_declaration')").bind(t, uid),
    ...['terms', 'privacy', 'special_category', 'age_declaration'].map((k) => db.prepare('INSERT INTO consents (user_id, kind, version, granted_at) VALUES (?, ?, ?, ?)').bind(uid, k, version, t)),
  ]);
  await advanceStep(db, uid, 'profile');
  return json({ ok: true });
});

route('POST', '/api/profil', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ displayName?: string; bio?: string; city?: string; gender?: string; seeking?: string[]; minAge?: number; maxAge?: number }>(ctx.request);
  if (!(await hasConsent(db, uid, 'special_category'))) fail('NEXO_CONSENT_REQUIRED');
  if (!b.gender || !GENDERS_ALLOWED.includes(b.gender)) fail('NEXO_INVALID_GENDER');
  const seeking = [...new Set(Array.isArray(b.seeking) ? b.seeking : [])].sort();
  if (!seeking.length || seeking.some((g) => !GENDERS_ALLOWED.includes(g))) fail('NEXO_INVALID_SEEKING');
  const minAge = Number(b.minAge), maxAge = Number(b.maxAge);
  if (!(minAge >= 18 && maxAge <= 35 && maxAge >= minAge)) fail('NEXO_INVALID_AGE_RANGE');
  const name = String(b.displayName ?? '').trim();
  if (name.length < 1 || name.length > 40) fail('NEXO_INVALID_NAME');
  const bio = String(b.bio ?? '').trim().slice(0, 300) || null;
  const city = String(b.city ?? '').trim().slice(0, 40) || null;
  if (!(await db.prepare('SELECT 1 FROM profile_private WHERE user_id = ?').bind(uid).first())) fail('NEXO_AGE_REQUIRED');
  const t = ctx.now.toISOString();
  await db.batch([
    db.prepare('UPDATE profiles SET display_name = ?, bio = ?, city = ?, updated_at = ? WHERE id = ?').bind(name, bio, city, t, uid),
    db.prepare('UPDATE profile_private SET min_age = ?, max_age = ? WHERE user_id = ?').bind(minAge, maxAge, uid),
    db.prepare('INSERT INTO sensitive_attributes (user_id, gender_enc, seeking_enc, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET gender_enc = excluded.gender_enc, seeking_enc = excluded.seeking_enc, updated_at = excluded.updated_at')
      .bind(uid, await encrypt(ctx.env.ATTR_KEY, b.gender!), await encrypt(ctx.env.ATTR_KEY, seeking.join(',')), t),
    // ponowne podanie danych po wycofaniu zgody wznawia rejestrację od quizu
    db.prepare("UPDATE profiles SET status = 'onboarding' WHERE id = ? AND status = 'paused'").bind(uid),
  ]);
  await advanceStep(db, uid, 'quiz');
  return json({ ok: true });
});

// Zdjęcie profilowe: sam plik JPEG w treści (aplikacja zmniejsza go i usuwa EXIF przed wysłaniem). Do 3 MB.
route('POST', '/api/zdjecie', async (ctx) => {
  const uid = await requireUser(ctx);
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  const data = await ctx.request.arrayBuffer();
  const bytes = new Uint8Array(data);
  if (data.byteLength < 100 || data.byteLength > 3 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8) fail('NEXO_INVALID_PHOTO');
  const old = await ctx.env.DB.prepare('SELECT photo_key FROM profiles WHERE id = ?').bind(uid).first<{ photo_key: string | null }>();
  const key = `p/${uid}/${randomToken().slice(0, 12)}.jpg`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: 'image/jpeg' } });
  // Nowe zdjęcie = znaczek „Zweryfikowane zdjęcie” znika (selfie potwierdzało poprzednie zdjęcie).
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('UPDATE profiles SET photo_key = ?, verified = 0 WHERE id = ?').bind(key, uid),
    ctx.env.DB.prepare("DELETE FROM verifications WHERE user_id = ? AND status <> 'pending'").bind(uid),
  ]);
  if (old?.photo_key) await ctx.env.ZDJECIA!.delete(old.photo_key).catch(() => undefined);
  return json({ ok: true });
});

/** Zapis listy zdjęć; zmiana głównego zdejmuje znaczek „Zweryfikowane” (selfie potwierdzało poprzednie główne). */
async function savePhotoKeys(ctx: Ctx, uid: string, keys: string[], mainChanged: boolean) {
  const db = ctx.env.DB;
  await db.batch([
    db.prepare('UPDATE profiles SET photo_key = ?, photo_keys = ? WHERE id = ?').bind(keys[0] ?? null, JSON.stringify(keys.slice(1)), uid),
    ...(mainChanged ? [
      db.prepare('UPDATE profiles SET verified = 0 WHERE id = ?').bind(uid),
      db.prepare("DELETE FROM verifications WHERE user_id = ? AND status <> 'pending'").bind(uid),
    ] : []),
  ]);
}
const photosOf = async (ctx: Ctx, uid: string) => {
  const p = await ctx.env.DB.prepare('SELECT photo_key, photo_keys FROM profiles WHERE id = ?').bind(uid).first<{ photo_key: string | null; photo_keys: string | null }>();
  return p ? allPhotoKeys(p) : [];
};
const photoList = async (ctx: Ctx, uid: string, keys: string[]) => (await Promise.all(keys.map((k) => photoUrl(ctx, uid, k)))).filter((u): u is string => !!u);

// Dodatkowe zdjęcie profilu (11.12.2026): JPEG w treści jak /api/zdjecie, dopisywane na koniec (bez zdjęć – zostaje głównym).
route('POST', '/api/zdjecia', async (ctx) => {
  const uid = await requireUser(ctx);
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  const keys = await photosOf(ctx, uid);
  if (keys.length >= PROFILE_PHOTOS) fail('NEXO_PROFILE_PHOTOS_FULL');
  const data = await ctx.request.arrayBuffer();
  const bytes = new Uint8Array(data);
  if (data.byteLength < 100 || data.byteLength > 3 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8) fail('NEXO_INVALID_PHOTO');
  const key = `p/${uid}/${randomToken().slice(0, 12)}.jpg`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: 'image/jpeg' } });
  const next = [...keys, key];
  await savePhotoKeys(ctx, uid, next, keys.length === 0);
  return json({ photos: await photoList(ctx, uid, next) });
});

// Usunięcie zdjęcia (indeks w liście, 0 = główne – wtedy główne zostaje kolejne) albo ustawienie jako główne.
route('POST', '/api/zdjecia/zmien', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ index?: number; action?: string }>(ctx.request);
  const keys = await photosOf(ctx, uid);
  const i = Number(b.index);
  if (!Number.isInteger(i) || i < 0 || i >= keys.length) fail('NEXO_INVALID_ACTION');
  let next: string[];
  if (b.action === 'remove') {
    next = keys.filter((_, j) => j !== i);
    if (ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(keys[i]).catch(() => undefined);
  } else if (b.action === 'main') {
    next = [keys[i], ...keys.filter((_, j) => j !== i)];
  } else return fail('NEXO_INVALID_ACTION');
  await savePhotoKeys(ctx, uid, next, next[0] !== keys[0]);
  return json({ photos: await photoList(ctx, uid, next) });
});

// Weryfikacja selfie (4.12.2026): selfie (JPEG, do 3 MB) czeka na moderatora, który porównuje je ze zdjęciem profilu.
// Bez automatycznego rozpoznawania twarzy. Po decyzji selfie jest usuwane.
route('GET', '/api/weryfikacja', async (ctx) => {
  const uid = await requireUser(ctx);
  const r = await ctx.env.DB.prepare('SELECT status FROM verifications WHERE user_id = ?').bind(uid).first<{ status: string }>();
  return json({ status: r?.status ?? 'none' });
});
route('POST', '/api/weryfikacja', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  const p = await db.prepare('SELECT photo_key, verified FROM profiles WHERE id = ?').bind(uid).first<{ photo_key: string | null; verified: number }>();
  if (!p?.photo_key) fail('NEXO_PHOTO_REQUIRED');
  if (p!.verified) return json({ status: 'approved' });
  const data = await ctx.request.arrayBuffer();
  const bytes = new Uint8Array(data);
  if (data.byteLength < 100 || data.byteLength > 3 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8) fail('NEXO_INVALID_PHOTO');
  const old = await db.prepare('SELECT selfie_key FROM verifications WHERE user_id = ?').bind(uid).first<{ selfie_key: string | null }>();
  const key = `v/${uid}/${randomToken().slice(0, 12)}.jpg`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: 'image/jpeg' } });
  await db.prepare(`INSERT INTO verifications (user_id, selfie_key, status, created_at) VALUES (?, ?, 'pending', ?)
    ON CONFLICT (user_id) DO UPDATE SET selfie_key = excluded.selfie_key, status = 'pending', created_at = excluded.created_at, reviewed_at = NULL`).bind(uid, key, ctx.now.toISOString()).run();
  if (old?.selfie_key) await ctx.env.ZDJECIA!.delete(old.selfie_key).catch(() => undefined);
  ctx.waitUntil(notify(ctx, 'admin', { title: 'Selfie do weryfikacji', body: 'Nowe selfie czeka na sprawdzenie w panelu.', url: '/admin' }).catch(() => undefined));
  return json({ status: 'pending' });
});

route('GET', '/api/zdjecie/:id', async (ctx, [id]) => {
  const k = ctx.url.searchParams.get('k') ?? '', e = Number(ctx.url.searchParams.get('e')), s = ctx.url.searchParams.get('s') ?? '';
  const uid = decodeURIComponent(id);
  // v/… – selfie do weryfikacji; podpisany adres dostaje tylko panel.
  if (!ctx.env.ZDJECIA || !(k.startsWith(`p/${uid}/`) || k.startsWith(`v/${uid}/`)) || !(e * 1000 > ctx.now.getTime())) return new Response('', { status: 404 });
  if ((await hmac(ctx.env.CODE_PEPPER, `z:${uid}|${k}|${e}`)).slice(0, 32) !== s) return new Response('', { status: 403 });
  const obj = await ctx.env.ZDJECIA.get(k);
  if (!obj) return new Response('', { status: 404 });
  return new Response(obj.body as BodyInit, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
});

route('POST', '/api/quiz', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ answers?: number[]; tags?: string[] }>(ctx.request);
  const answers = Array.isArray(b.answers) ? b.answers.map(Number) : [];
  if (!validAnswers(answers)) fail('NEXO_INVALID_QUIZ');
  const tags = (Array.isArray(b.tags) ? b.tags : []).map((t) => String(t).slice(0, 30)).slice(0, MAX_TAGS);
  await ctx.env.DB.prepare('INSERT INTO quiz_responses (user_id, answers, tags, updated_at, version) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET answers = excluded.answers, tags = excluded.tags, updated_at = excluded.updated_at, version = excluded.version')
    .bind(uid, JSON.stringify(answers), JSON.stringify(tags), ctx.now.toISOString(), QUIZ_VERSION).run();
  await recomputeModel(ctx, uid);
  await advanceStep(ctx.env.DB, uid, 'how');
  return json({ ok: true });
});

// Gust: wygląd i styl życia (własne cechy i co się podoba). Wszystko opcjonalne.
route('POST', '/api/gust', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ looks?: unknown; lookPrefs?: unknown }>(ctx.request);
  const own = cleanLooks(b.looks), likes = cleanLookPrefs(b.lookPrefs);
  await ctx.env.DB.prepare('INSERT INTO looks (user_id, own, likes, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET own = excluded.own, likes = excluded.likes, updated_at = excluded.updated_at')
    .bind(uid, JSON.stringify(own), JSON.stringify(likes), ctx.now.toISOString()).run();
  // nowe propozycje policzą się już z gustem; stare (jeszcze niezdecydowane) przeliczą się przy kolejnych
  return json({ ok: true });
});

async function completeOnboarding(ctx: Ctx, uid: string) {
  const db = ctx.env.DB;
  const pp = await db.prepare('SELECT birthdate FROM profile_private WHERE user_id = ?').bind(uid).first<{ birthdate: string }>();
  if (!pp || ageOn(pp.birthdate, ctx.now) < 18) fail('NEXO_AGE_REQUIRED');
  if (!(await hasConsent(db, uid, 'special_category')) || !(await hasConsent(db, uid, 'terms'))) fail('NEXO_CONSENT_REQUIRED');
  if (!(await db.prepare('SELECT 1 FROM sensitive_attributes WHERE user_id = ?').bind(uid).first())) fail('NEXO_PROFILE_REQUIRED');
  if (!(await db.prepare('SELECT 1 FROM quiz_responses WHERE user_id = ?').bind(uid).first())) fail('NEXO_QUIZ_REQUIRED');
  if (!(await db.prepare('SELECT 1 FROM preference_models WHERE user_id = ?').bind(uid).first())) await recomputeModel(ctx, uid);
  await db.prepare("UPDATE profiles SET status = 'active', onboarding_step = 'done' WHERE id = ? AND status IN ('onboarding', 'paused')").bind(uid).run();
}
// „Jak to działa” → od razu aktywne konto (treningu już nie ma).
route('POST', '/api/jak-to-dziala', async (ctx) => {
  await completeOnboarding(ctx, await requireUser(ctx));
  return json({ ok: true });
});
route('POST', '/api/zakoncz', async (ctx) => {
  await completeOnboarding(ctx, await requireUser(ctx));
  return json({ ok: true });
});

route('POST', '/api/trening', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ swipes?: { profileId: string; liked: boolean }[] }>(ctx.request);
  const swipes = (Array.isArray(b.swipes) ? b.swipes : []).filter((s) => trainingProfileById(String(s.profileId))).slice(0, 100);
  if (swipes.length) {
    await ctx.env.DB.batch(swipes.map((s) => ctx.env.DB.prepare('INSERT INTO training_swipes (user_id, profile_id, liked, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, profile_id) DO UPDATE SET liked = excluded.liked')
      .bind(uid, String(s.profileId), s.liked ? 1 : 0, ctx.now.toISOString())));
  }
  const model = await recomputeModel(ctx, uid);
  return json({ confidence: model?.confidence ?? 0 });
});
route('GET', '/api/trening', async (ctx) => {
  const uid = await requireUser(ctx);
  const { results } = await ctx.env.DB.prepare('SELECT profile_id FROM training_swipes WHERE user_id = ?').bind(uid).all<{ profile_id: string }>();
  return json(results.map((r) => r.profile_id));
});

route('POST', '/api/zakres-wieku', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ minAge?: number; maxAge?: number }>(ctx.request);
  const minAge = Number(b.minAge), maxAge = Number(b.maxAge);
  if (!(minAge >= 18 && maxAge <= 35 && maxAge >= minAge)) fail('NEXO_INVALID_AGE_RANGE');
  await ctx.env.DB.prepare('UPDATE profile_private SET min_age = ?, max_age = ? WHERE user_id = ?').bind(minAge, maxAge, uid).run();
  return json({ ok: true });
});

// ---------------------------------------------------------------------------
// Odkrywaj, Oczekujące, decyzje
// ---------------------------------------------------------------------------

async function activeMe(ctx: Ctx, uid: string) {
  const pool = await loadPool(ctx);
  const me = pool.find((p) => p.person.id === uid);
  if (!me) fail('NEXO_ACCOUNT_NOT_ACTIVE', 403);
  return { me: me!, pool };
}

route('GET', '/api/odkrywaj', async (ctx) => {
  const uid = await requireUser(ctx);
  const { me, pool } = await activeMe(ctx, uid);
  // Przerwa: Odkrywaj pusty (aplikacja pokazuje „Masz przerwę”).
  if (me.onBreak) return json([]);
  const excluded = await excludedIds(ctx.env.DB, uid);
  const { results } = await ctx.env.DB.prepare("SELECT candidate_id FROM suggestions WHERE user_id = ? AND kind = 'daily' AND status = 'pending'").bind(uid).all<{ candidate_id: string }>();
  for (const r of results) excluded.add(r.candidate_id);
  await insertSuggestions(ctx, uid, 'discover', rankCandidates(me.person, me.model, await candidatesFor(ctx, pool), { excluded, limit: DISCOVER_BATCH, now: ctx.now }));
  return json(await suggestionCards(ctx, uid, 'discover'));
});

route('GET', '/api/oczekujace', async (ctx) => {
  const uid = await requireUser(ctx);
  await recomputeModel(ctx, uid);
  const { me, pool } = await activeMe(ctx, uid);
  if (!me.onBreak) await topUp(ctx, me, pool);
  return json(await suggestionCards(ctx, uid, 'daily'));
});

route('GET', '/api/karta/:id', async (ctx, [id]) => {
  const uid = await requireUser(ctx);
  const target = decodeURIComponent(id);
  if (await isBlockedBetween(ctx.env.DB, uid, target)) return json(null);
  const { results } = await ctx.env.DB.prepare('SELECT candidate_id, score, breakdown, shared_tags, looks_matched FROM suggestions WHERE user_id = ? AND candidate_id = ?').bind(uid, target).all<SuggestionRow>();
  return json((await cardsFor(ctx, results, uid))[0] ?? null);
});

// Cofnięcie ostatniej decyzji: tylko najnowszej i tylko gdy nie powstała z niej para (iskra).
// Osoba wraca do propozycji (status „pending”), a model gustu liczy się bez tej decyzji.
route('POST', '/api/cofnij', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ userId?: string }>(ctx.request);
  const target = String(b.userId ?? '');
  const last = await db.prepare('SELECT target_id FROM decisions WHERE actor_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').bind(uid).first<{ target_id: string }>();
  if (!last || last.target_id !== target) fail('NEXO_UNDO_NONE', 409);
  const [a, bb] = uid < target ? [uid, target] : [target, uid];
  if (await db.prepare('SELECT 1 FROM matches WHERE user_a = ? AND user_b = ?').bind(a, bb).first()) fail('NEXO_UNDO_MATCHED', 409);
  await db.batch([
    db.prepare('DELETE FROM decisions WHERE actor_id = ? AND target_id = ?').bind(uid, target),
    db.prepare("UPDATE suggestions SET status = 'pending' WHERE user_id = ? AND candidate_id = ?").bind(uid, target),
  ]);
  ctx.waitUntil(recomputeModel(ctx, uid).catch(() => undefined));
  return json({ ok: true });
});

route('POST', '/api/decyzja', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ userId?: string; decision?: string }>(ctx.request);
  const decision = b.decision === 'approve' ? 'approve' : b.decision === 'reject' ? 'reject' : fail('NEXO_INVALID_DECISION');
  return json({ matchId: await applyDecision(ctx, uid, String(b.userId ?? ''), decision) });
});

/** „Tak” / „Nie” dla osoby z propozycji (Odkrywaj, Oczekujące, druga szansa). Obopólne „tak” = dopasowanie. */
async function applyDecision(ctx: Ctx, uid: string, target: string, decision: 'approve' | 'reject'): Promise<string | null> {
  const db = ctx.env.DB;
  if (!(await db.prepare("SELECT 1 FROM profiles WHERE id = ? AND status = 'active'").bind(uid).first())) fail('NEXO_ACCOUNT_NOT_ACTIVE');
  const sug = await db.prepare('SELECT id, kind FROM suggestions WHERE user_id = ? AND candidate_id = ?').bind(uid, target).first<{ id: number; kind: string }>();
  if (!sug) fail('NEXO_NOT_SUGGESTED');
  await db.batch([
    db.prepare('INSERT INTO decisions (actor_id, target_id, decision, source, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(uid, target, decision, sug!.kind, ctx.now.toISOString()),
    db.prepare('UPDATE suggestions SET status = ? WHERE id = ?').bind(decision === 'approve' ? 'approved' : 'rejected', sug!.id),
  ]);
  let matchId: string | null = null;
  if (decision === 'approve' && (await db.prepare("SELECT 1 FROM decisions WHERE actor_id = ? AND target_id = ? AND decision = 'approve'").bind(target, uid).first()) && !(await isBlockedBetween(db, uid, target))) {
    const [a, bb] = uid < target ? [uid, target] : [target, uid];
    const id = crypto.randomUUID();
    // Bez ustalania zasad: para od razu może pisać.
    await db.prepare("INSERT INTO matches (id, user_a, user_b, status, created_at) VALUES (?, ?, ?, 'active', ?) ON CONFLICT (user_a, user_b) DO NOTHING").bind(id, a, bb, ctx.now.toISOString()).run();
    const m = await db.prepare('SELECT id FROM matches WHERE user_a = ? AND user_b = ?').bind(a, bb).first<{ id: string }>();
    matchId = m?.id ?? null;
    if (matchId === id) ctx.waitUntil(sendPush(ctx, [target], 'Nowe dopasowanie! ✨', 'Ktoś, kto ma podobnie, też Cię zatwierdził. Napisz pierwszą wiadomość.', { screen: 'spark', matchId }));
  }
  ctx.waitUntil(recomputeModel(ctx, uid).catch(() => undefined));
  return matchId;
}

// ---------------------------------------------------------------------------
// Druga szansa (10.12.2026)
// ---------------------------------------------------------------------------

/** Raz na tyle dni Nexo pokazuje jedną osobę, która dostała „nie”, choć bardzo pasuje. */
export const SECOND_CHANCE_DAYS = 30;
/** „Nie” musi mieć co najmniej tyle dni – świeżych decyzji nie podważamy. */
export const SECOND_CHANCE_AFTER_DAYS = 3;
/** Tylko bardzo wysokie dopasowanie. */
export const SECOND_CHANCE_MIN_SCORE = 80;

/** Czy osoba z drugiej szansy nadal może ją dostać: moje „nie” stoi, ona mnie nie odrzuciła, aktywna, bez przerwy i blokady. */
async function secondChanceOk(ctx: Ctx, uid: string, target: string): Promise<boolean> {
  const db = ctx.env.DB;
  const row = await db.prepare(
    `SELECT 1 FROM decisions d JOIN profiles p ON p.id = d.target_id
     WHERE d.actor_id = ? AND d.target_id = ? AND d.decision = 'reject' AND p.status = 'active' AND p.on_break = 0
       AND NOT EXISTS (SELECT 1 FROM decisions x WHERE x.actor_id = d.target_id AND x.target_id = d.actor_id AND x.decision = 'reject')`,
  ).bind(uid, target).first();
  return !!row && !(await isBlockedBetween(db, uid, target));
}

route('GET', '/api/druga-szansa', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const me = await db.prepare('SELECT p.on_break, pp.second_chance_at, pp.second_chance_id FROM profiles p JOIN profile_private pp ON pp.user_id = p.id WHERE p.id = ?')
    .bind(uid).first<{ on_break: number; second_chance_at: string | null; second_chance_id: string | null }>();
  if (!me || me.on_break) return json(null);
  const recent = me.second_chance_at && ctx.now.getTime() - Date.parse(me.second_chance_at) < SECOND_CHANCE_DAYS * 864e5;
  let target: string | null = null;
  if (recent) {
    // W tym miesiącu już była: pokazujemy tę samą osobę, dopóki nie ma odpowiedzi.
    if (me.second_chance_id && (await secondChanceOk(ctx, uid, me.second_chance_id))) target = me.second_chance_id;
  } else {
    const { results } = await db.prepare(
      `SELECT d.target_id FROM decisions d JOIN suggestions s ON s.user_id = d.actor_id AND s.candidate_id = d.target_id
       WHERE d.actor_id = ? AND d.decision = 'reject' AND d.created_at <= ? AND s.score >= ? ORDER BY s.score DESC LIMIT 20`,
    ).bind(uid, new Date(ctx.now.getTime() - SECOND_CHANCE_AFTER_DAYS * 864e5).toISOString(), SECOND_CHANCE_MIN_SCORE).all<{ target_id: string }>();
    for (const r of results) {
      if (await secondChanceOk(ctx, uid, r.target_id)) {
        target = r.target_id;
        break;
      }
    }
    if (target) await db.prepare('UPDATE profile_private SET second_chance_at = ?, second_chance_id = ? WHERE user_id = ?').bind(ctx.now.toISOString(), target, uid).run();
  }
  if (!target) return json(null);
  const { results } = await db.prepare('SELECT candidate_id, score, breakdown, shared_tags, looks_matched FROM suggestions WHERE user_id = ? AND candidate_id = ?').bind(uid, target).all<SuggestionRow>();
  return json((await cardsFor(ctx, results, uid))[0] ?? null);
});

/** Odpowiedź na drugą szansę: „tak” zdejmuje dawne „nie” i działa jak zwykłe „tak”; „nie” zostawia decyzję i chowa kartę. */
route('POST', '/api/druga-szansa', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ userId?: string; decision?: string }>(ctx.request);
  const target = String(b.userId ?? '');
  const decision = b.decision === 'approve' ? 'approve' : b.decision === 'reject' ? 'reject' : fail('NEXO_INVALID_DECISION');
  const cur = await db.prepare('SELECT second_chance_id FROM profile_private WHERE user_id = ?').bind(uid).first<{ second_chance_id: string | null }>();
  if (!target || cur?.second_chance_id !== target || !(await secondChanceOk(ctx, uid, target))) fail('NEXO_INVALID_ACTION');
  await db.prepare('UPDATE profile_private SET second_chance_id = NULL WHERE user_id = ?').bind(uid).run();
  if (decision === 'reject') return json({ matchId: null });
  await db.batch([
    db.prepare('DELETE FROM decisions WHERE actor_id = ? AND target_id = ?').bind(uid, target),
    db.prepare("UPDATE suggestions SET status = 'pending' WHERE user_id = ? AND candidate_id = ?").bind(uid, target),
  ]);
  return json({ matchId: await applyDecision(ctx, uid, target, 'approve') });
});

// ---------------------------------------------------------------------------
// Iskry i czat
// ---------------------------------------------------------------------------

route('GET', '/api/iskry', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  // Rozmowa schowana z listy po „Zakończ z szacunkiem” znika tylko u osoby, która ją schowała.
  const { results } = await db.prepare("SELECT * FROM matches WHERE ((user_a = ? AND hidden_a = 0) OR (user_b = ? AND hidden_b = 0)) AND status <> 'closed' ORDER BY created_at DESC").bind(uid, uid)
    .all<{ id: string; user_a: string; user_b: string; status: string; created_at: string; found_request_by: string | null; found_app: string | null; found_confirmed_at: string | null; read_a: number | null; read_b: number | null; ended_by: string | null; ended_at: string | null }>();
  const out = [];
  for (const m of results) {
    const other = m.user_a === uid ? m.user_b : m.user_a;
    const p = await db.prepare('SELECT display_name, photo_key, verified FROM profiles WHERE id = ?').bind(other).first<{ display_name: string | null; photo_key: string | null; verified: number | null }>();
    const score = await db.prepare('SELECT score FROM suggestions WHERE user_id = ? AND candidate_id = ?').bind(uid, other).first<{ score: number }>();
    out.push({ unread: await unreadIn(db, m, uid), quiet: m.ended_at ? null : await quietOf(ctx, m, uid), date: await datePlanOf(ctx, uid, m.id),
      ended: m.ended_at ? { byMe: m.ended_by === uid, at: m.ended_at } : null,
      matchId: m.id, otherId: other, name: p?.display_name ?? '—', photoUrl: await photoUrl(ctx, other, p?.photo_key ?? null), verified: !!p?.verified,
      // Pary sprzed rezygnacji z zasad rozmowy (status rules_pending) też są już otwarte.
      status: 'active', score: score?.score ?? null, foundRequestBy: m.found_request_by,
      foundApp: m.found_app ?? null, foundConfirmed: !!m.found_confirmed_at,
    });
  }
  return json(out);
});

/** Cicha rozmowa (8.12.2026): po tylu dniach bez wiadomości lista Czatów i rozmowa podpowiadają, a telefon raz przypomina. */
export const QUIET_DAYS = 2;
/** Dłuższej ciszy już nie przypominamy – para najwyraźniej skończyła rozmowę. */
export const QUIET_MAX_DAYS = 14;
/** „Idę na randkę”: tyle godzin po umówionej godzinie Nexo pyta „Wszystko OK?”. */
export const DATE_CHECK_HOURS = 3;

/** 'waiting' – druga osoba napisała ostatnia i czeka; 'silent' – nikt jeszcze nie napisał. Oba po QUIET_DAYS ciszy. */
async function quietOf(ctx: Ctx, m: { id: string; created_at: string }, uid: string): Promise<'waiting' | 'silent' | null> {
  const last = await ctx.env.DB.prepare('SELECT sender_id, created_at FROM messages WHERE match_id = ? AND hidden = 0 ORDER BY id DESC LIMIT 1').bind(m.id).first<{ sender_id: string; created_at: string }>();
  const age = ctx.now.getTime() - Date.parse(last?.created_at ?? m.created_at);
  if (age < QUIET_DAYS * 864e5) return null;
  if (!last) return 'silent';
  return last.sender_id !== uid ? 'waiting' : null;
}

/** Ostatni plan „Idę na randkę” bez odpowiedzi na „Wszystko OK?” (do 7 dni po spotkaniu). ask = już pora zapytać. */
async function datePlanOf(ctx: Ctx, uid: string, matchId: string) {
  const r = await ctx.env.DB.prepare('SELECT id, place, at FROM date_plans WHERE user_id = ? AND match_id = ? AND answer IS NULL ORDER BY id DESC LIMIT 1').bind(uid, matchId).first<{ id: number; place: string; at: string }>();
  if (!r) return null;
  const since = ctx.now.getTime() - Date.parse(r.at);
  if (since > 7 * 864e5) return null;
  return { id: String(r.id), place: r.place, at: r.at, ask: since >= DATE_CHECK_HOURS * 36e5 };
}

/**
 * Nieprzeczytane w rozmowie: wiadomości drugiej osoby po ostatnio przeczytanej. Nowa para, której jeszcze
 * nie otwarto i w której nikt nie napisał, liczy się jako 1 (tak jak dawna kropka przy „Czaty”).
 */
async function unreadIn(db: D1Database, m: { id: string; user_a: string; read_a: number | null; read_b: number | null }, uid: string): Promise<number> {
  const read = m.user_a === uid ? m.read_a : m.read_b;
  const row = await db.prepare('SELECT COUNT(*) AS n FROM messages WHERE match_id = ? AND sender_id <> ? AND hidden = 0 AND id > ?')
    .bind(m.id, uid, read ?? 0).first<{ n: number }>();
  const n = row?.n ?? 0;
  if (n > 0 || read !== null) return n;
  return (await db.prepare('SELECT 1 FROM messages WHERE match_id = ? AND hidden = 0 LIMIT 1').bind(m.id).first()) ? 0 : 1;
}

route('POST', '/api/przeczytane', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  const col = m.user_a === uid ? 'read_a' : 'read_b';
  await db.prepare(`UPDATE matches SET ${col} = (SELECT COALESCE(MAX(id), 0) FROM messages WHERE match_id = ?) WHERE id = ?`).bind(m.id, m.id).run();
  return json({ ok: true });
});

/** „pisze…” (10.12.2026): aplikacja zgłasza pisanie najwyżej co kilka sekund, druga strona widzi je przez TYPING_MS. */
export const TYPING_MS = 6000;
route('POST', '/api/pisze', async (ctx) => {
  const uid = await requireUser(ctx);
  const m = await matchOf(ctx, uid, (await body<{ matchId?: string }>(ctx.request)).matchId);
  await ctx.env.DB.prepare(`UPDATE matches SET ${m.user_a === uid ? 'typing_a' : 'typing_b'} = ? WHERE id = ?`).bind(ctx.now.toISOString(), m.id).run();
  return json({ ok: true });
});
/**
 * Wyspa na żywo (10.12.2026): co się teraz dzieje – ktoś pisze (w dowolnej rozmowie), najbliższa randka z „Idę na randkę”
 * (do 7 dni przed, potem pytanie „Jak poszło?”) i ile osób czeka w Oczekujących. Aplikacja odpytuje co kilka sekund.
 */
route('GET', '/api/na-zywo', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const since = new Date(ctx.now.getTime() - TYPING_MS).toISOString();
  const typing = await db.prepare(
    `SELECT m.id AS match_id, p.display_name FROM matches m JOIN profiles p ON p.id = CASE WHEN m.user_a = ? THEN m.user_b ELSE m.user_a END
     WHERE (m.user_a = ? OR m.user_b = ?) AND m.status <> 'closed' AND m.ended_at IS NULL
       AND CASE WHEN m.user_a = ? THEN m.typing_b ELSE m.typing_a END >= ? LIMIT 1`,
  ).bind(uid, uid, uid, uid, since).first<{ match_id: string; display_name: string | null }>();
  const plan = await db.prepare(
    `SELECT d.match_id, d.place, d.at, p.display_name FROM date_plans d JOIN matches m ON m.id = d.match_id
       JOIN profiles p ON p.id = CASE WHEN m.user_a = ? THEN m.user_b ELSE m.user_a END
     WHERE d.user_id = ? AND d.answer IS NULL AND d.at <= ? AND d.at >= ? ORDER BY d.at LIMIT 1`,
  ).bind(uid, uid, new Date(ctx.now.getTime() + 7 * 864e5).toISOString(), new Date(ctx.now.getTime() - 7 * 864e5).toISOString())
    .first<{ match_id: string; place: string; at: string; display_name: string | null }>();
  const pending = (await db.prepare("SELECT COUNT(*) AS n FROM suggestions WHERE user_id = ? AND kind = 'daily' AND status = 'pending'").bind(uid).first<{ n: number }>())?.n ?? 0;
  return json({
    typing: typing ? { matchId: typing.match_id, name: typing.display_name ?? '—' } : null,
    date: plan ? { matchId: plan.match_id, name: plan.display_name ?? '—', place: plan.place, at: plan.at, ask: ctx.now.getTime() - Date.parse(plan.at) >= DATE_CHECK_HOURS * 36e5 } : null,
    pending,
  });
});

/** Stan rozmowy: do której wiadomości druga osoba przeczytała (dla „Przeczytane”) i czy właśnie pisze. */
route('GET', '/api/rozmowa-stan', async (ctx) => {
  const uid = await requireUser(ctx);
  const m = await matchOf(ctx, uid, ctx.url.searchParams.get('match'));
  const r = await ctx.env.DB.prepare('SELECT read_a, read_b, typing_a, typing_b FROM matches WHERE id = ?').bind(m.id).first<{ read_a: number | null; read_b: number | null; typing_a: string | null; typing_b: string | null }>();
  const mineA = m.user_a === uid;
  const read = mineA ? r?.read_b : r?.read_a;
  const typing = mineA ? r?.typing_b : r?.typing_a;
  return json({ readUpTo: read ? String(read) : null, typing: !!typing && ctx.now.getTime() - Date.parse(typing) < TYPING_MS });
});

route('GET', '/api/wiadomosci', async (ctx) => {
  const uid = await requireUser(ctx);
  const m = await matchOf(ctx, uid, ctx.url.searchParams.get('match'));
  const after = Number(ctx.url.searchParams.get('po') ?? 0) || 0;
  const db = ctx.env.DB;
  const { results } = await db.prepare('SELECT id, match_id, sender_id, body, kind, audio_key, audio_ms, warn, created_at FROM messages WHERE match_id = ? AND id > ? AND hidden = 0 ORDER BY id LIMIT 500')
    .bind(m.id, after).all<{ id: number; match_id: string; sender_id: string; body: string; kind: string | null; audio_key: string | null; audio_ms: number | null; warn: string | null; created_at: string }>();
  // Reakcje (8.12.2026): ile osób dało dane emoji i czy ja (rozmowa ma 2 osoby, więc najwyżej 2 na wiadomość).
  const { results: rx } = await db.prepare('SELECT r.message_id, r.user_id, r.emoji FROM message_reactions r JOIN messages x ON x.id = r.message_id WHERE x.match_id = ? AND x.id > ? ORDER BY r.created_at')
    .bind(m.id, after).all<{ message_id: number; user_id: string; emoji: string }>();
  const reactions = new Map<number, { emoji: string; count: number; mine: boolean }[]>();
  for (const r of rx) {
    const list = reactions.get(r.message_id) ?? [];
    const hit = list.find((x) => x.emoji === r.emoji);
    if (hit) { hit.count += 1; hit.mine ||= r.user_id === uid; } else list.push({ emoji: r.emoji, count: 1, mine: r.user_id === uid });
    reactions.set(r.message_id, list);
  }
  // Stała kolejność, jak na pasku reakcji w aplikacji.
  for (const list of reactions.values()) list.sort((x, y) => REACTIONS.indexOf(x.emoji) - REACTIONS.indexOf(y.emoji));
  const out = [];
  for (const r of results) {
    out.push({
      id: String(r.id), matchId: r.match_id, senderId: r.sender_id, body: r.body, createdAt: r.created_at,
      kind: r.kind === 'voice' ? 'voice' : r.kind === 'goodbye' ? 'goodbye' : 'text',
      ...(r.audio_key ? { audioUrl: await feedbackPhotoUrl(ctx, r.audio_key), audioMs: r.audio_ms ?? 0 } : {}),
      // Ostrzeżenie widzi tylko odbiorca.
      warn: r.sender_id !== uid ? r.warn ?? null : null,
      reactions: reactions.get(r.id) ?? [],
    });
  }
  return json(out);
});

/** Reakcje na wiadomości (8.12.2026). Jedna na osobę – to samo emoji drugi raz albo null ją zdejmuje. */
export const REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];
route('POST', '/api/reakcja', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; messageId?: string; emoji?: string | null }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  const id = Number(b.messageId);
  if (!(await db.prepare('SELECT 1 FROM messages WHERE id = ? AND match_id = ? AND hidden = 0').bind(id, m.id).first())) fail('NEXO_NOT_FOUND', 404);
  const emoji = b.emoji == null ? null : String(b.emoji);
  if (emoji !== null && !REACTIONS.includes(emoji)) fail('NEXO_INVALID_MESSAGE');
  const cur = await db.prepare('SELECT emoji FROM message_reactions WHERE message_id = ? AND user_id = ?').bind(id, uid).first<{ emoji: string }>();
  if (emoji === null || cur?.emoji === emoji) await db.prepare('DELETE FROM message_reactions WHERE message_id = ? AND user_id = ?').bind(id, uid).run();
  else await db.prepare('INSERT INTO message_reactions (message_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = excluded.emoji, created_at = excluded.created_at')
    .bind(id, uid, emoji, ctx.now.toISOString()).run();
  return json({ ok: true });
});

/** Wiadomość głosowa (8.12.2026): nagranie z przeglądarki (WebM/Ogg/MP4), do 2 MB i 2 minut; plik w R2 `a/<para>/…`. */
const VOICE_MAX_BYTES = 2 * 1024 * 1024;
const VOICE_MAX_MS = 120_000;
function audioKind(b: Uint8Array): string | null {
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'weba';
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) === 'OggS') return 'ogg';
  if (String.fromCharCode(b[4], b[5], b[6], b[7]) === 'ftyp') return 'm4a';
  return null;
}
route('POST', '/api/wiadomosci/glos', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  const m = await matchOf(ctx, uid, ctx.url.searchParams.get('match'));
  if (m.status === 'closed' || m.ended_at) fail('NEXO_CHAT_CLOSED');
  if (!(await db.prepare("SELECT 1 FROM profiles WHERE id = ? AND status = 'active'").bind(uid).first())) fail('NEXO_ACCOUNT_NOT_ACTIVE');
  if (await isBlockedBetween(db, m.user_a, m.user_b)) fail('NEXO_BLOCKED');
  const ms = Math.round(Number(ctx.url.searchParams.get('ms')));
  const data = await ctx.request.arrayBuffer();
  const ext = data.byteLength >= 100 ? audioKind(new Uint8Array(data, 0, 12)) : null;
  if (!ext || data.byteLength > VOICE_MAX_BYTES || !(ms > 300 && ms <= VOICE_MAX_MS + 2000)) fail('NEXO_INVALID_VOICE');
  const key = `a/${m.id}/${randomToken().slice(0, 16)}.${ext}`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: MEDIA_TYPES[ext!] } });
  await db.prepare("INSERT INTO messages (match_id, sender_id, body, hidden, kind, audio_key, audio_ms, created_at) VALUES (?, ?, '', 0, 'voice', ?, ?, ?)")
    .bind(m.id, uid, key, Math.min(ms, VOICE_MAX_MS), ctx.now.toISOString()).run();
  const other = m.user_a === uid ? m.user_b : m.user_a;
  ctx.waitUntil(sendPush(ctx, [other], 'Nexo', 'Nowa wiadomość głosowa.', { screen: 'spark', matchId: m.id }));
  return json({ ok: true });
});

/** Pytanie dnia (8.12.2026): odpowiedź drugiej osoby tylko dla kogoś, kto już odpowiedział. */
async function pairQuestionFor(ctx: Ctx, m: { id: string }, uid: string) {
  const day = warsawDate(ctx.now);
  const index = pairQuestionIndex(m.id, day);
  const { results } = await ctx.env.DB.prepare('SELECT user_id, answer FROM pair_answers WHERE match_id = ? AND day = ?').bind(m.id, day).all<{ user_id: string; answer: number }>();
  const mine = results.find((r) => r.user_id === uid)?.answer ?? null;
  const theirs = results.find((r) => r.user_id !== uid);
  return { day, index, mine, theirs: mine !== null ? theirs?.answer ?? null : null, theyAnswered: !!theirs };
}
route('GET', '/api/pytanie-dnia', async (ctx) => {
  const uid = await requireUser(ctx);
  const m = await matchOf(ctx, uid, ctx.url.searchParams.get('match'));
  return json(await pairQuestionFor(ctx, m, uid));
});
route('POST', '/api/pytanie-dnia', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; answer?: number }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  if (m.status === 'closed') fail('NEXO_CHAT_CLOSED');
  const day = warsawDate(ctx.now);
  const index = pairQuestionIndex(m.id, day);
  const answer = Number(b.answer);
  if (!Number.isInteger(answer) || answer < 0 || answer >= PAIR_QUESTIONS[index].options.length) fail('NEXO_INVALID_MESSAGE');
  // Odpowiedzi się nie zmienia – inaczej można by podejrzeć i dopasować się do drugiej osoby.
  const res = await db.prepare('INSERT INTO pair_answers (match_id, day, user_id, question, answer, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(m.id, day, uid, index, answer, ctx.now.toISOString()).run();
  const out = await pairQuestionFor(ctx, m, uid);
  if (res.meta?.changes && !out.theyAnswered) {
    const other = m.user_a === uid ? m.user_b : m.user_a;
    ctx.waitUntil(sendPush(ctx, [other], 'Nexo', 'Pytanie dnia czeka na Twoją odpowiedź.', { screen: 'spark', matchId: m.id }));
  }
  return json(out);
});

/**
 * „Idę na randkę” (8.12.2026): miejsce i godzina spotkania (aplikacja daje to też do wysłania znajomej osobie),
 * DATE_CHECK_HOURS później Nexo pyta „Wszystko OK?”. Plan widzi tylko osoba, która go zapisała.
 */
route('POST', '/api/randka', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; place?: string; at?: string }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  const place = String(b.place ?? '').trim().slice(0, 200);
  const at = Date.parse(String(b.at ?? ''));
  if (!place || !Number.isFinite(at) || at < ctx.now.getTime() - 36e5 || at > ctx.now.getTime() + 60 * 864e5) fail('NEXO_INVALID_DATE_PLAN');
  await db.batch([
    db.prepare('DELETE FROM date_plans WHERE user_id = ? AND match_id = ? AND answer IS NULL').bind(uid, m.id),
    db.prepare('INSERT INTO date_plans (user_id, match_id, place, at, created_at) VALUES (?, ?, ?, ?, ?)').bind(uid, m.id, place, new Date(at).toISOString(), ctx.now.toISOString()),
  ]);
  return json(await datePlanOf(ctx, uid, m.id));
});
route('POST', '/api/randka/odpowiedz', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ id?: string; ok?: boolean; cancel?: boolean }>(ctx.request);
  const plan = await db.prepare('SELECT id, match_id FROM date_plans WHERE id = ? AND user_id = ? AND answer IS NULL').bind(Number(b.id), uid).first<{ id: number; match_id: string }>();
  if (!plan) fail('NEXO_NOT_FOUND', 404);
  const answer = b.cancel ? 'odwolana' : b.ok ? 'ok' : 'pomoc';
  await db.prepare('UPDATE date_plans SET answer = ?, answered_at = ? WHERE id = ?').bind(answer, ctx.now.toISOString(), plan!.id).run();
  if (answer === 'pomoc') {
    ctx.waitUntil(notify(ctx, 'admin', { title: 'Po randce: prośba o pomoc', body: 'Ktoś po spotkaniu odpowiedział, że nie wszystko jest OK. Sprawdź zgłoszenia.', url: '/admin' }).catch(() => undefined));
  }
  return json({ ok: true });
});

route('POST', '/api/wiadomosci', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; body?: string }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  const text = String(b.body ?? '').trim();
  if (text.length < 1 || text.length > 2000) fail('NEXO_INVALID_MESSAGE');
  if (m.status === 'closed' || m.ended_at) fail('NEXO_CHAT_CLOSED');
  if (!(await db.prepare("SELECT 1 FROM profiles WHERE id = ? AND status = 'active'").bind(uid).first())) fail('NEXO_ACCOUNT_NOT_ACTIVE');
  if (await isBlockedBetween(db, m.user_a, m.user_b)) fail('NEXO_BLOCKED');
  const abuse = detectAbuse(text, MODERATION_TERMS);
  const res = await db.prepare('INSERT INTO messages (match_id, sender_id, body, hidden, warn, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(m.id, uid, text, abuse.flagged ? 1 : 0, scamWarning(text), ctx.now.toISOString()).run();
  // Wysłana wiadomość kończy „pisze…”.
  await db.prepare(`UPDATE matches SET ${m.user_a === uid ? 'typing_a' : 'typing_b'} = NULL WHERE id = ?`).bind(m.id).run();
  if (abuse.flagged) {
    // Zero tolerancji: wiadomość jest ukryta, konto zawieszone do decyzji moderatora.
    await db.batch([
      db.prepare("UPDATE profiles SET status = 'suspended' WHERE id = ? AND status <> 'banned'").bind(uid),
      db.prepare("INSERT INTO moderation_queue (user_id, source, message_id, matched_terms, created_at) VALUES (?, 'auto', ?, ?, ?)").bind(uid, res.meta?.last_row_id ?? null, JSON.stringify(abuse.matched), ctx.now.toISOString()),
    ]);
  } else {
    const other = m.user_a === uid ? m.user_b : m.user_a;
    ctx.waitUntil(sendPush(ctx, [other], 'Nexo', 'Nowa wiadomość.', { screen: 'spark', matchId: m.id }));
  }
  return json({ ok: true });
});

// „Zakończ z szacunkiem” (10.12.2026): życzliwe pożegnanie (gotowe albo własne) i rozmowa zamknięta u obu osób.
// Para widzi pożegnanie, ale nie może już pisać; każda strona może potem schować rozmowę z listy.
route('POST', '/api/zakoncz-rozmowe', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; preset?: number; text?: string }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  if (m.status === 'closed' || m.ended_at) fail('NEXO_CHAT_CLOSED');
  const own = String(b.text ?? '').trim();
  const text = own || GOODBYES[Number(b.preset)] || fail('NEXO_INVALID_MESSAGE');
  if (text.length > GOODBYE_LEN || detectAbuse(text, MODERATION_TERMS).flagged) fail('NEXO_INVALID_MESSAGE');
  const t = ctx.now.toISOString();
  await db.batch([
    db.prepare("INSERT INTO messages (match_id, sender_id, body, kind, hidden, created_at) VALUES (?, ?, ?, 'goodbye', 0, ?)").bind(m.id, uid, text, t),
    db.prepare(`UPDATE matches SET ended_by = ?, ended_at = ?, ${m.user_a === uid ? 'typing_a' : 'typing_b'} = NULL WHERE id = ?`).bind(uid, t, m.id),
  ]);
  const other = m.user_a === uid ? m.user_b : m.user_a;
  ctx.waitUntil(sendPush(ctx, [other], 'Nexo', 'Ktoś zakończył z Tobą rozmowę – z szacunkiem, kilkoma miłymi słowami.', { screen: 'spark', matchId: m.id }));
  return json({ ok: true });
});
route('POST', '/api/schowaj-rozmowe', async (ctx) => {
  const uid = await requireUser(ctx);
  const m = await matchOf(ctx, uid, (await body<{ matchId?: string }>(ctx.request)).matchId);
  if (!m.ended_at) fail('NEXO_INVALID_ACTION');
  await ctx.env.DB.prepare(`UPDATE matches SET ${m.user_a === uid ? 'hidden_a' : 'hidden_b'} = 1 WHERE id = ?`).bind(m.id).run();
  return json({ ok: true });
});

/**
 * „Nie znika bez słowa” (10.12.2026): co najmniej 2 rozmowy, w których ktoś pisał, i żadnej, w której druga osoba
 * czeka dłużej niż GHOST_DAYS bez odpowiedzi ani zakończenia.
 */
async function respectfulOf(db: D1Database, id: string, now: Date): Promise<boolean> {
  const talked = (await db.prepare('SELECT COUNT(DISTINCT match_id) AS n FROM messages WHERE sender_id = ? AND hidden = 0').bind(id).first<{ n: number }>())?.n ?? 0;
  if (talked < 2) return false;
  const since = new Date(now.getTime() - GHOST_DAYS * 864e5).toISOString();
  const ghosted = await db.prepare(
    `SELECT 1 FROM matches m WHERE (m.user_a = ? OR m.user_b = ?) AND m.status <> 'closed' AND m.ended_at IS NULL
       AND (SELECT x.sender_id FROM messages x WHERE x.match_id = m.id AND x.hidden = 0 ORDER BY x.id DESC LIMIT 1) <> ?
       AND (SELECT x.created_at FROM messages x WHERE x.match_id = m.id AND x.hidden = 0 ORDER BY x.id DESC LIMIT 1) < ? LIMIT 1`,
  ).bind(id, id, id, since).first();
  return !ghosted;
}

route('POST', '/api/zglos', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ userId?: string; matchId?: string | null; reason?: string; details?: string }>(ctx.request);
  const target = String(b.userId ?? '');
  if (!target || target === uid || !REPORT_REASONS.includes(String(b.reason))) fail('NEXO_INVALID_REPORT');
  const knows = await db.prepare('SELECT 1 FROM suggestions WHERE (user_id = ? AND candidate_id = ?) OR (user_id = ? AND candidate_id = ?)').bind(uid, target, target, uid).first()
    || await db.prepare('SELECT 1 FROM matches WHERE user_a = ? AND user_b = ?').bind(uid < target ? uid : target, uid < target ? target : uid).first();
  if (!knows) fail('NEXO_INVALID_REPORT');
  const recent = await db.prepare('SELECT COUNT(*) AS n FROM reports WHERE reporter_id = ? AND created_at > ?').bind(uid, new Date(ctx.now.getTime() - 864e5).toISOString()).first<{ n: number }>();
  const flags = await db.prepare('SELECT false_reports AS n FROM profile_private WHERE user_id = ?').bind(uid).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 5 || (flags?.n ?? 0) >= 3) fail('NEXO_REPORT_LIMIT');
  const t = ctx.now.toISOString();
  const res = await db.prepare('INSERT INTO reports (reporter_id, reported_id, match_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(uid, target, b.matchId ?? null, b.reason, String(b.details ?? '').trim().slice(0, 1000) || null, t).run();
  const [a, bb] = uid < target ? [uid, target] : [target, uid];
  await db.batch([
    db.prepare("UPDATE profiles SET status = 'suspended' WHERE id = ? AND status <> 'banned'").bind(target),
    db.prepare("INSERT INTO moderation_queue (user_id, source, report_id, created_at) VALUES (?, 'report', ?, ?)").bind(target, res.meta?.last_row_id ?? null, t),
    db.prepare('INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(uid, target, t),
    db.prepare("UPDATE matches SET status = 'closed' WHERE user_a = ? AND user_b = ?").bind(a, bb),
  ]);
  ctx.waitUntil(notify(ctx, 'admin', { title: 'Zgłoszona osoba', body: 'Ktoś zgłosił osobę w aplikacji – konto wstrzymane do decyzji.', url: '/admin' }).catch(() => undefined));
  return json({ ok: true });
});

route('POST', '/api/blokuj', async (ctx) => {
  const uid = await requireUser(ctx);
  const target = String((await body<{ userId?: string }>(ctx.request)).userId ?? '');
  if (!target || target === uid) fail('NEXO_INVALID_REPORT');
  const [a, b] = uid < target ? [uid, target] : [target, uid];
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(uid, target, ctx.now.toISOString()),
    ctx.env.DB.prepare("UPDATE matches SET status = 'closed' WHERE user_a = ? AND user_b = ?").bind(a, b),
  ]);
  return json({ ok: true });
});

const FOUND_APPS = ['instagram', 'messenger', 'inna'];

// „Znaleźliśmy się”: jedna osoba proponuje przejście na inną aplikację (Instagram, Messenger…), druga potwierdza.
// Konta zostają – kontaktami para wymienia się sama w czacie.
route('POST', '/api/znalezlismy', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; action?: string; app?: string }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  const other = m.user_a === uid ? m.user_b : m.user_a;
  if (b.action === 'propose') {
    const app = FOUND_APPS.includes(String(b.app)) ? String(b.app) : fail('NEXO_INVALID_ACTION');
    const r = await db.prepare("UPDATE matches SET found_request_by = ?, found_app = ? WHERE id = ? AND status <> 'closed' AND found_request_by IS NULL AND found_confirmed_at IS NULL")
      .bind(uid, app, m.id).run();
    if (r.meta?.changes) ctx.waitUntil(sendPush(ctx, [other], 'Nexo', 'Ktoś proponuje przejście na inną aplikację. Potwierdź w rozmowie.', { screen: 'spark', matchId: m.id }));
  } else if (b.action === 'cancel') {
    await db.prepare('UPDATE matches SET found_request_by = NULL, found_app = NULL, found_confirmed_at = NULL WHERE id = ?').bind(m.id).run();
  } else if (b.action === 'confirm') {
    if (m.status === 'closed' || m.found_request_by !== other) fail('NEXO_NOT_REQUESTED', 409);
    await db.prepare('UPDATE matches SET found_confirmed_at = ? WHERE id = ?').bind(ctx.now.toISOString(), m.id).run();
  } else fail('NEXO_INVALID_ACTION');
  return json({ ok: true });
});

// ---------------------------------------------------------------------------
// Zgody i powiadomienia
// ---------------------------------------------------------------------------

route('GET', '/api/zgody', async (ctx) => {
  const uid = await requireUser(ctx);
  const { results } = await ctx.env.DB.prepare('SELECT kind, version, granted_at FROM consents WHERE user_id = ? AND withdrawn_at IS NULL ORDER BY granted_at').bind(uid).all<{ kind: string; version: string; granted_at: string }>();
  return json(results.map((r) => ({ kind: r.kind, version: r.version, grantedAt: r.granted_at })));
});

route('POST', '/api/zgody/wycofaj', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const kind = String((await body<{ kind?: string }>(ctx.request)).kind ?? '');
  await db.prepare('UPDATE consents SET withdrawn_at = ? WHERE user_id = ? AND kind = ? AND withdrawn_at IS NULL').bind(ctx.now.toISOString(), uid, kind).run();
  if (kind === 'special_category') {
    await db.batch([
      db.prepare('DELETE FROM sensitive_attributes WHERE user_id = ?').bind(uid),
      db.prepare("UPDATE profiles SET status = 'paused', onboarding_step = 'profile' WHERE id = ? AND status IN ('active', 'onboarding')").bind(uid),
    ]);
  } else if (kind === 'terms' || kind === 'privacy') {
    await db.prepare("UPDATE profiles SET status = 'paused' WHERE id = ? AND status = 'active'").bind(uid).run();
  } else if (kind === 'push') {
    await db.prepare('DELETE FROM push_tokens WHERE user_id = ?').bind(uid).run();
  }
  return json({ ok: true });
});

route('POST', '/api/powiadomienia', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ token?: string | null; version?: string }>(ctx.request);
  const t = ctx.now.toISOString();
  await rememberLang(ctx, uid, null);
  if (b.token) {
    if (!(await hasConsent(db, uid, 'push'))) await db.prepare("INSERT INTO consents (user_id, kind, version, granted_at) VALUES (?, 'push', ?, ?)").bind(uid, String(b.version ?? 'szkic'), t).run();
    await db.prepare('INSERT INTO push_tokens (user_id, token, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(uid, String(b.token).slice(0, 300), t).run();
  } else {
    await db.batch([
      db.prepare("UPDATE consents SET withdrawn_at = ? WHERE user_id = ? AND kind = 'push' AND withdrawn_at IS NULL").bind(t, uid),
      db.prepare('DELETE FROM push_tokens WHERE user_id = ?').bind(uid),
    ]);
  }
  return json({ ok: true });
});

// ---------------------------------------------------------------------------
// Zgłoszenia problemów i nabór testerów (bez logowania)
// ---------------------------------------------------------------------------

const FEEDBACK_KINDS = ['blad', 'pomysl', 'pytanie', 'konto', 'inne'];
route('POST', '/api/zgloszenie', async (ctx) => {
  const db = ctx.env.DB;
  const uid = await sessionUser(ctx);
  const ip = clientIp(ctx.request);
  // Zgłoszenia tylko od testerów: osoba zapisana do testów (przepustka z zapisu) albo zalogowana w aplikacji.
  const testerId = await testerFromToken(ctx);
  const tester = testerId ? { id: testerId } : null;
  if (!uid && !tester) fail('NEXO_TESTER_REQUIRED', 403);
  if (await tooMany(db, ip, 'zgloszenie', 10, 86400, ctx.now)) fail('NEXO_FEEDBACK_LIMIT', 429);
  const b = await body<{ kind?: string; message?: string; contactEmail?: string; platform?: string; appVersion?: string; files?: number }>(ctx.request);
  const message = String(b.message ?? '').trim();
  // 3.12.2026: zgłoszenie wymaga opisu; błąd – także co najmniej jednego zdjęcia albo nagrania (dosyłane zaraz potem).
  // Pomysły, pytania i reszta mogą być bez plików.
  if (message.length < 10) fail('NEXO_FEEDBACK_EMPTY');
  const kind = FEEDBACK_KINDS.includes(String(b.kind)) ? String(b.kind) : 'inne';
  if (kind === 'blad' && !(Number(b.files) >= 1)) fail('NEXO_FEEDBACK_MEDIA');
  const contact = String(b.contactEmail ?? '').trim().toLowerCase();
  if (contact && !EMAIL_RE.test(contact)) fail('NEXO_INVALID_EMAIL');
  await recordAttempt(db, ip, 'zgloszenie', ctx.now);
  const res = await db.prepare('INSERT INTO feedback (user_id, tester_id, kind, message, contact_email, platform, app_version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(uid, tester?.id ?? null, kind, message.slice(0, 2000), contact.slice(0, 200) || null, String(b.platform ?? '').slice(0, 40) || null, String(b.appVersion ?? '').slice(0, 40) || null, ctx.now.toISOString()).run();
  const id = res.meta?.last_row_id ?? 0;
  const KIND_TITLE: Record<string, string> = { blad: 'Nowy błąd', pomysl: 'Nowy pomysł', pytanie: 'Nowe pytanie', konto: 'Zgłoszenie: konto', inne: 'Nowe zgłoszenie' };
  ctx.waitUntil(notify(ctx, 'admin', { title: KIND_TITLE[kind], body: message, url: '/admin' }).catch(() => undefined));
  // przepustka do dołączenia zrzutów ekranu do tego zgłoszenia (bez logowania)
  return json({ ok: true, id, uploadToken: (await hmac(ctx.env.CODE_PEPPER, `f:${id}`)).slice(0, 32) });
});

/**
 * Zdjęcie albo nagranie do zgłoszenia: sam plik w treści, najwyżej 3 na zgłoszenie, do godziny od wysłania.
 * Rodzaj rozpoznajemy po pierwszych bajtach: JPEG / PNG (do 3 MB), MP4 / MOV / WebM (do 50 MB).
 */
const FEEDBACK_PHOTOS = 3;
const MEDIA_TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', weba: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4' };
function mediaKind(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
  if (String.fromCharCode(b[4], b[5], b[6], b[7]) === 'ftyp') return String.fromCharCode(b[8], b[9]) === 'qt' ? 'mov' : 'mp4';
  return null;
}
route('POST', '/api/zgloszenie/:id/zdjecie', async (ctx, [rawId]) => {
  const db = ctx.env.DB;
  const id = Number(rawId);
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  if (ctx.url.searchParams.get('t') !== (await hmac(ctx.env.CODE_PEPPER, `f:${id}`)).slice(0, 32)) fail('NEXO_NOT_FOUND', 404);
  const fb = await db.prepare('SELECT photos, created_at FROM feedback WHERE id = ?').bind(id).first<{ photos: string | null; created_at: string }>();
  if (!fb || ctx.now.getTime() - Date.parse(fb.created_at) > 3600e3) fail('NEXO_NOT_FOUND', 404);
  const photos = parseJson<string[]>(fb!.photos, []);
  if (photos.length >= FEEDBACK_PHOTOS) fail('NEXO_TOO_MANY_FILES');
  const data = await ctx.request.arrayBuffer();
  const ext = data.byteLength >= 100 ? mediaKind(new Uint8Array(data, 0, 12)) : null;
  const video = ext === 'mp4' || ext === 'mov' || ext === 'webm';
  if (!ext || data.byteLength > (video ? 50 : 3) * 1024 * 1024) fail('NEXO_INVALID_MEDIA');
  const key = `f/${id}/${randomToken().slice(0, 12)}.${ext}`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: MEDIA_TYPES[ext!] } });
  await db.prepare('UPDATE feedback SET photos = ? WHERE id = ?').bind(JSON.stringify([...photos, key]), id).run();
  return json({ ok: true });
});

/** Podpisany adres pliku zgłoszenia (do podglądu w panelu; ważny 1–2 godziny). */
async function feedbackPhotoUrl(ctx: Ctx, key: string): Promise<string> {
  const exp = Math.ceil(ctx.now.getTime() / 3600000) * 3600 + 3600;
  const sig = (await hmac(ctx.env.CODE_PEPPER, `fz:${key}|${exp}`)).slice(0, 32);
  return `/api/zgloszenie-zdjecie?k=${encodeURIComponent(key)}&e=${exp}&s=${sig}`;
}
route('GET', '/api/zgloszenie-zdjecie', async (ctx) => {
  const k = ctx.url.searchParams.get('k') ?? '', e = Number(ctx.url.searchParams.get('e')), s = ctx.url.searchParams.get('s') ?? '';
  // f/ – pliki zgłoszeń, g/ – zdjęcia z czatu testerów (5.12.2026), a/ – wiadomości głosowe (8.12.2026)
  if (!ctx.env.ZDJECIA || !(k.startsWith('f/') || k.startsWith('g/') || k.startsWith('a/')) || !(e * 1000 > ctx.now.getTime())) return new Response('', { status: 404 });
  if ((await hmac(ctx.env.CODE_PEPPER, `fz:${k}|${e}`)).slice(0, 32) !== s) return new Response('', { status: 403 });
  const type = MEDIA_TYPES[k.split('.').pop() ?? ''] ?? 'image/jpeg';
  // „Pobierz” w panelu (7.12.2026): &pobierz=1 – przeglądarka zapisuje plik zamiast go otwierać
  const save: Record<string, string> = ctx.url.searchParams.get('pobierz') === '1'
    ? { 'Content-Disposition': `attachment; filename="nexo-${k.startsWith('f/') ? 'zgloszenie' : 'czat'}-${k.split('/').slice(1).join('-').replace(/[^\w.-]/g, '')}"` } : {};
  // Nagrania: Safari odtwarza wideo tylko z obsługą fragmentów (Range).
  const m = /^bytes=(\d+)-(\d*)$/.exec(ctx.request.headers.get('Range') ?? '');
  if (m) {
    const offset = Number(m[1]);
    const end = m[2] ? Number(m[2]) : undefined;
    const obj = await ctx.env.ZDJECIA.get(k, { range: { offset, length: end !== undefined ? end - offset + 1 : undefined } });
    if (!obj) return new Response('', { status: 404 });
    const size = obj.size ?? 0;
    const last = Math.min(end ?? size - 1, size - 1);
    return new Response(obj.body as BodyInit, { status: 206, headers: {
      'Content-Type': type, 'Content-Range': `bytes ${offset}-${last}/${size}`, 'Content-Length': String(last - offset + 1), 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600', ...save,
    } });
  }
  const obj = await ctx.env.ZDJECIA.get(k);
  if (!obj) return new Response('', { status: 404 });
  return new Response(obj.body as BodyInit, { headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600', ...save } });
});

/**
 * Błędy z telefonów (10.12.2026): aplikacja, /testy i panel zgłaszają tu wyjątki JS i błędy serwera, które zobaczyły.
 * Bez logowania (błąd może być przy wejściu), najwyżej ERRORS_PER_HOUR z jednego adresu; nic poza opisem błędu,
 * ekranem, przeglądarką i wersją – bez treści wiadomości i danych z formularzy.
 */
const ERRORS_PER_HOUR = 30;
export const ERRORS_KEEP_DAYS = 30;
const ERROR_KINDS = ['js', 'promise', 'api', 'render'];
route('POST', '/api/blad', async (ctx) => {
  const db = ctx.env.DB;
  const ip = clientIp(ctx.request);
  if (await tooMany(db, ip, 'blad', ERRORS_PER_HOUR, 3600, ctx.now)) return json({ ok: false });
  await recordAttempt(db, ip, 'blad', ctx.now);
  const b = await body<{ kind?: string; message?: string; screen?: string; device?: string; version?: string }>(ctx.request);
  const message = String(b.message ?? '').trim().slice(0, 600);
  if (!message) return json({ ok: false });
  const kind = ERROR_KINDS.includes(String(b.kind)) ? String(b.kind) : 'js';
  await db.prepare('INSERT INTO client_errors (kind, message, screen, device, version, user_id, tester_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(kind, message, String(b.screen ?? '').slice(0, 120) || null, String(b.device ?? '').slice(0, 160) || null, String(b.version ?? '').slice(0, 40) || null,
      await sessionUser(ctx), await testerFromToken(ctx), ctx.now.toISOString()).run();
  return json({ ok: true });
});

route('POST', '/api/testy', async (ctx) => {
  const db = ctx.env.DB;
  const ip = clientIp(ctx.request);
  const b = await body<{ name?: string; platform?: string; device?: string; city?: string; motivation?: string; consent?: boolean; password?: string }>(ctx.request);
  if (!b.consent) fail('NEXO_CONSENT_REQUIRED');
  const raw = String(b.name ?? '').trim();
  if (!raw) fail('NEXO_NAME_REQUIRED');
  // nick: imię + pierwsza litera nazwiska + wiek, np. WiktoriaN20
  const name = normalizeTesterNick(raw);
  if (!name) fail('NEXO_NICK_FORMAT');
  if (!['ios', 'android', 'web'].includes(String(b.platform))) fail('NEXO_INVALID_PLATFORM');
  // model telefonu (iPhone / Android) albo nazwa przeglądarki – wymagane
  if (!String(b.device ?? '').trim()) fail('NEXO_DEVICE_REQUIRED');
  // hasło – do wejścia imieniem i hasłem na innym urządzeniu
  const password = String(b.password ?? '');
  if (password.length < 6 || password.length > 100) fail('NEXO_PASSWORD_SHORT');
  const { results: same } = await db.prepare('SELECT password_hash FROM testers WHERE lower(name) = lower(?)').bind(name).all<{ password_hash: string | null }>();
  for (const x of same) if (await checkPassword(ctx.env.CODE_PEPPER, password, x.password_hash)) fail('NEXO_TESTER_EXISTS');
  // bez e-maila nie wykryjemy powtórek – chroni limit zapisów z jednego adresu
  if (await tooMany(db, ip, 'testy', 5, 3600, ctx.now)) fail('NEXO_SIGNUP_LIMIT', 429);
  await recordAttempt(db, ip, 'testy', ctx.now);
  const s = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n) || null;
  // przepustka do czatu z Tobą (zapamiętana tylko na urządzeniu testera; w bazie HMAC)
  const token = randomToken();
  const res = await db.prepare('INSERT INTO testers (name, platform, device, city, motivation, token_hash, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(name, b.platform, s(b.device, 80), s(b.city, 60), s(b.motivation, 1000), await hmac(ctx.env.CODE_PEPPER, `t:${token}`), await hashPassword(ctx.env.CODE_PEPPER, password), ctx.now.toISOString()).run();
  void res;
  ctx.waitUntil(notify(ctx, 'admin', { title: 'Nowy zapis do testów', body: `${name} · ${b.platform === 'ios' ? 'iPhone' : b.platform === 'android' ? 'Android' : 'przeglądarka'}`, url: '/admin' }).catch(() => undefined));
  return json({ ok: true, token });
});

// ---------------------------------------------------------------------------
// Wspólny czat testerów (3.12.2026): wszyscy zapisani do testów i moderator w jednej rozmowie.
// Tester: nagłówek X-Tester-Token z zapisu albo z wejścia imieniem i hasłem.
// ---------------------------------------------------------------------------

type GroupRow = { id: number; tester_id: number | null; sender: string; body: string; photo_key: string | null; photo_keys: string | null; created_at: string; author: string | null };
/** Klucze zdjęć wiadomości: od 6.12.2026 lista (`photo_keys`), wcześniej jedno zdjęcie (`photo_key`). */
const groupPhotoKeys = (r: { photo_key: string | null; photo_keys: string | null }) => [...(r.photo_key ? [r.photo_key] : []), ...parseJson<string[]>(r.photo_keys, [])];
const groupOut = async (ctx: Ctx, r: GroupRow, me: number | null) => ({
  id: r.id, from: r.sender, testerId: r.tester_id, author: r.sender === 'admin' ? 'Nexo' : r.author ?? 'Tester', mine: r.sender === 'admin' ? me === null : r.tester_id === me,
  body: r.body, photos: await Promise.all(groupPhotoKeys(r).map((k) => feedbackPhotoUrl(ctx, k))), accessCode: null, createdAt: r.created_at,
});
/** Ostatnie 300 wiadomości albo tylko nowsze niż `after`. me – tester, który patrzy (null = panel). */
async function groupMessages(ctx: Ctx, after: number, me: number | null) {
  const db = ctx.env.DB;
  const sql = 'SELECT g.id, g.tester_id, g.sender, g.body, g.photo_key, g.photo_keys, g.created_at, t.name AS author FROM group_messages g LEFT JOIN testers t ON t.id = g.tester_id';
  const { results } = after > 0
    ? await db.prepare(`${sql} WHERE g.id > ? ORDER BY g.id LIMIT 500`).bind(after).all<GroupRow>()
    : await db.prepare(`SELECT * FROM (${sql} ORDER BY g.id DESC LIMIT 300) ORDER BY id`).all<GroupRow>();
  return Promise.all(results.map((r) => groupOut(ctx, r, me)));
}
/** Najwyżej tyle zdjęć w jednej wiadomości czatu testerów. */
export const GROUP_PHOTOS = 6;
/**
 * Zdjęcia na czacie testerów. 6.12.2026: najpierw wybór i podgląd (z podpisem) w aplikacji, potem wysyłka – każde zdjęcie
 * trafia osobno na serwer (`…/zdjecie` zwraca tylko klucz), a wiadomość z tekstem i listą kluczy idzie na końcu.
 * JPEG/PNG do 3 MB (aplikacja koduje je ponownie do JPEG – bez metadanych). Klucz z przedrostkiem osoby (`g/t<id>/`,
 * moderator `g/n/`) – do wiadomości można dołączyć tylko własne, jeszcze nieużyte pliki.
 */
async function saveGroupPhoto(ctx: Ctx, owner: string): Promise<string> {
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  const ip = clientIp(ctx.request);
  if (await tooMany(ctx.env.DB, ip, 'czat-zdjecie', 120, 3600, ctx.now)) fail('NEXO_LIMIT', 429);
  const data = await ctx.request.arrayBuffer();
  const ext = data.byteLength >= 100 ? mediaKind(new Uint8Array(data, 0, 12)) : null;
  if ((ext !== 'jpg' && ext !== 'png') || data.byteLength > 3 * 1024 * 1024) fail('NEXO_INVALID_PHOTO');
  await recordAttempt(ctx.env.DB, ip, 'czat-zdjecie', ctx.now);
  const key = `g/${owner}/${warsawDate(ctx.now)}-${randomToken().slice(0, 16)}.${ext}`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: MEDIA_TYPES[ext!] } });
  return key;
}
/** Treść i zdjęcia nowej wiadomości: tekst może być pusty, gdy są zdjęcia; klucze tylko własne i nieużyte. */
async function groupMessageInput(ctx: Ctx, owner: string): Promise<{ text: string; keys: string[] }> {
  const b = await body<{ body?: string; photos?: unknown }>(ctx.request);
  const text = String(b.body ?? '').trim();
  const keys = Array.isArray(b.photos) ? [...new Set(b.photos.map(String))] : [];
  if (keys.length > GROUP_PHOTOS) fail('NEXO_TOO_MANY_FILES');
  if (text.length > 2000 || (!text && !keys.length)) fail('NEXO_INVALID_MESSAGE');
  for (const k of keys) {
    if (!new RegExp(`^g/${owner}/[\\w-]+\\.(jpg|png)$`).test(k)) fail('NEXO_INVALID_PHOTO');
    if (await ctx.env.DB.prepare('SELECT 1 FROM group_messages WHERE photo_key = ? OR photo_keys LIKE ? UNION ALL SELECT 1 FROM private_messages WHERE photo_keys LIKE ?')
      .bind(k, `%"${k}"%`, `%"${k}"%`).first()) fail('NEXO_INVALID_PHOTO');
  }
  return { text, keys };
}
const photoNote = (keys: string[]) => (keys.length === 1 ? '📷 Zdjęcie' : `📷 Zdjęcia (${keys.length})`);
/** Usuwa pliki zdjęć z czatu (przy usuwaniu wiadomości albo osoby z zapisu). */
async function dropGroupPhotos(ctx: Ctx, where: string, arg: number) {
  const { results } = await ctx.env.DB.prepare(`SELECT photo_key, photo_keys FROM group_messages WHERE ${where} AND (photo_key IS NOT NULL OR photo_keys IS NOT NULL)`).bind(arg).all<{ photo_key: string | null; photo_keys: string | null }>();
  const keys = results.flatMap(groupPhotoKeys);
  if (keys.length && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(keys).catch(() => undefined);
}
/** Czy osoba z zapisów ma konto w aplikacji (konto założone z przepustką albo dawnym kodem dla niej). */
async function testerHasAccount(db: D1Database, testerId: number): Promise<boolean> {
  return !!(await db.prepare('SELECT 1 FROM profiles WHERE tester_id = ? UNION SELECT 1 FROM access_codes WHERE tester_id = ? AND used_at IS NOT NULL').bind(testerId, testerId).first());
}

async function requireTester(ctx: Ctx) {
  const id = await testerFromToken(ctx);
  const row = id ? await ctx.env.DB.prepare('SELECT id, name, status, password_hash, muted FROM testers WHERE id = ?').bind(id).first<{ id: number; name: string; status: string; password_hash: string | null; muted: number }>() : null;
  if (!row) fail('NEXO_TESTER_UNKNOWN', 401);
  // panel: kiedy tester ostatnio był na stronie (/testy odpytuje czat co 5 s – zapis najwyżej co 2 minuty)
  ctx.waitUntil(ctx.env.DB.prepare('UPDATE testers SET last_active_at = ? WHERE id = ? AND (last_active_at IS NULL OR last_active_at < ?)')
    .bind(ctx.now.toISOString(), row!.id, activeThreshold(ctx)).run().catch(() => undefined));
  return row!;
}
/** Tester z przepustki: z zapisu na tym urządzeniu (testers.token_hash) albo z logowania hasłem (tester_sessions). */
async function testerFromToken(ctx: Ctx): Promise<number | null> {
  const token = ctx.request.headers.get('X-Tester-Token') ?? '';
  if (!token) return null;
  const h = await hmac(ctx.env.CODE_PEPPER, `t:${token}`);
  const a = await ctx.env.DB.prepare('SELECT id FROM testers WHERE token_hash = ?').bind(h).first<{ id: number }>();
  if (a) return a.id;
  const b = await ctx.env.DB.prepare('SELECT tester_id AS id FROM tester_sessions WHERE token_hash = ?').bind(h).first<{ id: number }>();
  return b?.id ?? null;
}
route('GET', '/api/tester/czat', async (ctx) => {
  const me = await requireTester(ctx);
  const db = ctx.env.DB;
  // zalogowana w aplikacji osoba z przepustką testera → połącz konto z zapisem (widać w panelu)
  const uid = await sessionUser(ctx);
  if (uid) await db.prepare('UPDATE profiles SET tester_id = ? WHERE id = ? AND tester_id IS NULL').bind(me.id, uid).run();
  return json({ name: me.name, hasPassword: !!me.password_hash, muted: !!me.muted, joined: await testerHasAccount(db, me.id), messages: await groupMessages(ctx, Number(ctx.url.searchParams.get('po') ?? 0) || 0, me.id),
    ...(await privateState(db, me.id)) });
});
// Wejście do czatu nickiem i hasłem (inne urządzenie). Bez blokady po złych hasłach (prośba właściciela 4.12.2026).
route('POST', '/api/tester/wejdz', async (ctx) => {
  const db = ctx.env.DB;
  const b = await body<{ name?: string; password?: string }>(ctx.request);
  // nick wpisany dowolnie („martak 24”, „MARTAK24”) → postać z zapisu; stare zapisy (samo imię) – bez wielkości liter i spacji.
  // Porównanie w JS, bo lower() w SQLite nie zmienia polskich liter (Ł, Ś…).
  const key = (v: string) => (normalizeTesterNick(v) ?? v).replace(/\s+/g, '').toLocaleLowerCase('pl');
  const login = key(String(b.name ?? ''));
  const { results } = await db.prepare('SELECT id, name, password_hash FROM testers').all<{ id: number; name: string; password_hash: string | null }>();
  const same = results.filter((r) => key(r.name) === login);
  // hasło jak przy zapisie; spacja dopisana przez klawiaturę na końcu też przechodzi
  const raw = String(b.password ?? '');
  let found: number | null = null;
  for (const r of same) {
    if (await checkPassword(ctx.env.CODE_PEPPER, raw, r.password_hash) || (raw.trim() !== raw && await checkPassword(ctx.env.CODE_PEPPER, raw.trim(), r.password_hash))) found = r.id;
  }
  if (found === null) {
    // dokładniejszy powód: nie ma takiego nicku / zapis bez hasła / złe hasło
    if (!same.length) fail('NEXO_TESTER_NICK_UNKNOWN', 401);
    if (same.every((r) => !r.password_hash)) fail('NEXO_TESTER_NO_PASSWORD', 401);
    fail('NEXO_TESTER_LOGIN', 401);
  }
  return json({ token: await testerSession(ctx, found!) });
});
async function testerSession(ctx: Ctx, testerId: number): Promise<string> {
  const token = randomToken();
  await ctx.env.DB.prepare('INSERT INTO tester_sessions (token_hash, tester_id, created_at) VALUES (?, ?, ?)').bind(await hmac(ctx.env.CODE_PEPPER, `t:${token}`), testerId, ctx.now.toISOString()).run();
  return token;
}
// Wejście do czatu testerów kontem z aplikacji (4.12.2026): konto połączone z zapisem (profiles.tester_id) nie potrzebuje hasła.
route('POST', '/api/tester/z-konta', async (ctx) => {
  const uid = await requireUser(ctx);
  const row = await ctx.env.DB.prepare('SELECT p.tester_id FROM profiles p JOIN testers t ON t.id = p.tester_id WHERE p.id = ?').bind(uid).first<{ tester_id: number }>();
  if (!row) fail('NEXO_TESTER_NO_LINK', 404);
  return json({ token: await testerSession(ctx, row!.tester_id) });
});
// Ustawienie / zmiana hasła z poziomu czatu (np. osoby zapisane przed hasłami).
route('POST', '/api/tester/haslo', async (ctx) => {
  const me = await requireTester(ctx);
  const password = String((await body<{ password?: string }>(ctx.request)).password ?? '');
  if (password.length < 6 || password.length > 100) fail('NEXO_PASSWORD_SHORT');
  await ctx.env.DB.prepare('UPDATE testers SET password_hash = ? WHERE id = ?').bind(await hashPassword(ctx.env.CODE_PEPPER, password), me.id).run();
  return json({ ok: true });
});

route('POST', '/api/tester/czat', async (ctx) => {
  const me = await requireTester(ctx);
  const db = ctx.env.DB;
  if (me.muted) fail('NEXO_TESTER_MUTED', 403);
  const { text, keys } = await groupMessageInput(ctx, `t${me.id}`);
  const recent = await db.prepare("SELECT COUNT(*) AS n FROM group_messages WHERE tester_id = ? AND created_at > ?").bind(me.id, new Date(ctx.now.getTime() - 3600e3).toISOString()).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 30) fail('NEXO_LIMIT', 429);
  await db.prepare("INSERT INTO group_messages (tester_id, sender, body, photo_keys, created_at) VALUES (?, 'tester', ?, ?, ?)")
    .bind(me.id, text, keys.length ? JSON.stringify(keys) : null, ctx.now.toISOString()).run();
  ctx.waitUntil(notify(ctx, 'admin', { title: `Czat testerów · ${me.name}`, body: [keys.length ? photoNote(keys) : '', text].filter(Boolean).join(' · '), url: '/admin' }).catch(() => undefined));
  return json({ ok: true });
});
// Tester usuwa własną wiadomość (5.12.2026) – znika u wszystkich, razem ze zdjęciem. Cudzej nie usunie (404).
route('POST', '/api/tester/czat/usun', async (ctx) => {
  const me = await requireTester(ctx);
  const id = Number((await body<{ id?: number }>(ctx.request)).id);
  const own = await ctx.env.DB.prepare("SELECT 1 FROM group_messages WHERE id = ? AND tester_id = ? AND sender = 'tester'").bind(id, me.id).first();
  if (!own) fail('NEXO_NOT_FOUND', 404);
  await dropGroupPhotos(ctx, 'id = ?', id);
  await ctx.env.DB.prepare('DELETE FROM group_messages WHERE id = ?').bind(id).run();
  return json({ ok: true });
});
// Plik zdjęcia do wiadomości (6.12.2026): tylko zapis, wiadomość wysyła potem `POST /api/tester/czat` z kluczami.
route('POST', '/api/tester/czat/zdjecie', async (ctx) => {
  const me = await requireTester(ctx);
  // ?prywatne=1 – zdjęcie do rozmowy prywatnej z moderatorem: wyciszenie dotyczy tylko wspólnego czatu
  if (me.muted && ctx.url.searchParams.get('prywatne') !== '1') fail('NEXO_TESTER_MUTED', 403);
  return json({ key: await saveGroupPhoto(ctx, `t${me.id}`) });
});

// ---------------------------------------------------------------------------
// Prywatne rozmowy z testerami (7.12.2026): moderator pisze do jednej osoby, tylko ona to widzi i może odpisać.
// Obok wspólnego czatu; wyciszenie na wspólnym czacie nie blokuje rozmowy prywatnej. Zdjęcia jak na czacie
// (te same pliki `g/t<id>/…` i `g/n/…`, każdy klucz tylko raz). Przeczytane: testers.private_read (tester)
// i testers.private_admin_read (moderator) – numer ostatniej przeczytanej wiadomości.
// ---------------------------------------------------------------------------

type PrivateRow = { id: number; tester_id: number; sender: string; body: string; photo_keys: string | null; created_at: string };
const privateOut = async (ctx: Ctx, r: PrivateRow, name: string, viewer: 'tester' | 'admin') => ({
  id: r.id, from: r.sender, testerId: r.tester_id, author: r.sender === 'admin' ? 'Nexo' : name, mine: r.sender === viewer,
  body: r.body, photos: await Promise.all(parseJson<string[]>(r.photo_keys, []).map((k) => feedbackPhotoUrl(ctx, k))), accessCode: null, createdAt: r.created_at,
});
async function privateMessages(ctx: Ctx, testerId: number, name: string, viewer: 'tester' | 'admin', after: number) {
  const { results } = await ctx.env.DB.prepare(
    'SELECT * FROM (SELECT id, tester_id, sender, body, photo_keys, created_at FROM private_messages WHERE tester_id = ? AND id > ? ORDER BY id DESC LIMIT 300) ORDER BY id',
  ).bind(testerId, after).all<PrivateRow>();
  return Promise.all(results.map((r) => privateOut(ctx, r, name, viewer)));
}
/** Dla testera: ile wiadomości od moderatora jeszcze nie przeczytał i czy rozmowa w ogóle jest. */
async function privateState(db: D1Database, testerId: number) {
  const r = await db.prepare(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN p.sender = 'admin' AND p.id > t.private_read THEN 1 ELSE 0 END) AS unread
    FROM private_messages p JOIN testers t ON t.id = p.tester_id WHERE p.tester_id = ?`).bind(testerId).first<{ total: number; unread: number | null }>();
  return { privateCount: Number(r?.total ?? 0), privateUnread: Number(r?.unread ?? 0) };
}
async function sendPrivate(ctx: Ctx, testerId: number, sender: 'tester' | 'admin', owner: string) {
  const { text, keys } = await groupMessageInput(ctx, owner);
  const res = await ctx.env.DB.prepare('INSERT INTO private_messages (tester_id, sender, body, photo_keys, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(testerId, sender, text, keys.length ? JSON.stringify(keys) : null, ctx.now.toISOString()).run();
  // własna wiadomość = rozmowa przeczytana do niej
  const id = Number(res.meta?.last_row_id ?? 0);
  if (id) await ctx.env.DB.prepare(`UPDATE testers SET ${sender === 'tester' ? 'private_read' : 'private_admin_read'} = MAX(${sender === 'tester' ? 'private_read' : 'private_admin_read'}, ?) WHERE id = ?`).bind(id, testerId).run();
  return { text, keys };
}
async function dropPrivatePhotos(ctx: Ctx, where: string, arg: number) {
  const { results } = await ctx.env.DB.prepare(`SELECT photo_keys FROM private_messages WHERE ${where} AND photo_keys IS NOT NULL`).bind(arg).all<{ photo_keys: string | null }>();
  const keys = results.flatMap((r) => parseJson<string[]>(r.photo_keys, []));
  if (keys.length && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(keys).catch(() => undefined);
}

route('GET', '/api/tester/prywatne', async (ctx) => {
  const me = await requireTester(ctx);
  return json({ messages: await privateMessages(ctx, me.id, me.name, 'tester', Number(ctx.url.searchParams.get('po') ?? 0) || 0), ...(await privateState(ctx.env.DB, me.id)) });
});
route('POST', '/api/tester/prywatne', async (ctx) => {
  const me = await requireTester(ctx);
  const db = ctx.env.DB;
  const recent = await db.prepare("SELECT COUNT(*) AS n FROM private_messages WHERE tester_id = ? AND sender = 'tester' AND created_at > ?").bind(me.id, new Date(ctx.now.getTime() - 3600e3).toISOString()).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 30) fail('NEXO_LIMIT', 429);
  const { text, keys } = await sendPrivate(ctx, me.id, 'tester', `t${me.id}`);
  ctx.waitUntil(notify(ctx, 'admin', { title: `Prywatnie · ${me.name}`, body: [keys.length ? photoNote(keys) : '', text].filter(Boolean).join(' · '), url: '/admin' }).catch(() => undefined));
  return json({ ok: true });
});
route('POST', '/api/tester/prywatne/przeczytane', async (ctx) => {
  const me = await requireTester(ctx);
  await ctx.env.DB.prepare('UPDATE testers SET private_read = MAX(private_read, (SELECT COALESCE(MAX(id), 0) FROM private_messages WHERE tester_id = ?)) WHERE id = ?').bind(me.id, me.id).run();
  return json({ ok: true });
});
route('POST', '/api/tester/prywatne/usun', async (ctx) => {
  const me = await requireTester(ctx);
  const id = Number((await body<{ id?: number }>(ctx.request)).id);
  if (!(await ctx.env.DB.prepare("SELECT 1 FROM private_messages WHERE id = ? AND tester_id = ? AND sender = 'tester'").bind(id, me.id).first())) fail('NEXO_NOT_FOUND', 404);
  await dropPrivatePhotos(ctx, 'id = ?', id);
  await ctx.env.DB.prepare('DELETE FROM private_messages WHERE id = ?').bind(id).run();
  return json({ ok: true });
});

// ---------------------------------------------------------------------------
// Panel moderatora (/admin) – hasło ADMIN_KEY w nagłówku X-Admin-Key, jak panel fotografa.
// 5 błędnych haseł z jednego adresu = 15 minut blokady.
// ---------------------------------------------------------------------------

async function requireAdmin(ctx: Ctx) {
  if (!ctx.env.ADMIN_KEY) fail('NEXO_PANEL_OFF', 503);
  const ip = clientIp(ctx.request);
  if (await tooMany(ctx.env.DB, ip, 'panel', 5, 900, ctx.now)) fail('NEXO_LIMIT', 429);
  if (!(await equal(ctx.request.headers.get('X-Admin-Key') ?? '', ctx.env.ADMIN_KEY!))) {
    await recordAttempt(ctx.env.DB, ip, 'panel', ctx.now);
    fail('NEXO_ADMIN_PASSWORD', 401);
  }
}

route('GET', '/api/panel/sprawdz', async (ctx) => {
  await requireAdmin(ctx);
  return json({ ok: true });
});

route('GET', '/api/panel/moderacja', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare(
    `SELECT q.*, p.display_name AS user_name, p.status AS user_status, r.reason, r.details, rp.display_name AS reporter_name, m.body AS message
     FROM moderation_queue q LEFT JOIN profiles p ON p.id = q.user_id LEFT JOIN reports r ON r.id = q.report_id
     LEFT JOIN profiles rp ON rp.id = r.reporter_id LEFT JOIN messages m ON m.id = q.message_id
     ORDER BY (q.status = 'open') DESC, q.created_at DESC LIMIT 300`,
  ).all<Record<string, string | number | null>>();
  return json(results.map((r) => ({
    id: r.id, source: r.source, status: r.status, createdAt: r.created_at, reviewedAt: r.reviewed_at, notes: r.notes,
    userId: r.user_id, userName: r.user_name, userStatus: r.user_status, reason: r.reason, details: r.details, reporterName: r.reporter_name,
    matchedTerms: parseJson(r.matched_terms as string | null, null), message: r.message,
  })));
});

route('POST', '/api/panel/moderacja', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const b = await body<{ id?: number; decision?: string; notes?: string; flagReporter?: boolean }>(ctx.request);
  if (b.decision !== 'cleared' && b.decision !== 'banned') fail('NEXO_INVALID_DECISION');
  const item = await db.prepare("SELECT * FROM moderation_queue WHERE id = ? AND status = 'open'").bind(Number(b.id)).first<{ id: number; user_id: string; report_id: number | null }>();
  if (!item) fail('NEXO_QUEUE_ITEM_NOT_OPEN');
  await db.prepare('UPDATE moderation_queue SET status = ?, reviewed_at = ?, notes = ? WHERE id = ?').bind(b.decision, ctx.now.toISOString(), String(b.notes ?? '').trim() || null, item!.id).run();
  if (b.decision === 'banned') {
    await db.prepare("UPDATE profiles SET status = 'banned' WHERE id = ?").bind(item!.user_id).run();
  } else if (!(await db.prepare("SELECT 1 FROM moderation_queue WHERE user_id = ? AND status = 'open'").bind(item!.user_id).first())) {
    await db.prepare("UPDATE profiles SET status = 'active' WHERE id = ? AND status = 'suspended'").bind(item!.user_id).run();
  }
  if (b.decision === 'cleared' && b.flagReporter && item!.report_id) {
    await db.prepare('UPDATE profile_private SET false_reports = false_reports + 1 WHERE user_id = (SELECT reporter_id FROM reports WHERE id = ?)').bind(item!.report_id).run();
  }
  return json({ ok: true });
});

route('GET', '/api/panel/problemy', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare('SELECT f.*, t.name AS tester_name FROM feedback f LEFT JOIN testers t ON t.id = f.tester_id ORDER BY f.created_at DESC LIMIT 500').all<Record<string, string | number | null>>();
  const out = [];
  for (const r of results) {
    const keys = parseJson<string[]>(r.photos as string | null, []);
    out.push({
      id: r.id, kind: r.kind, message: r.message, contactEmail: r.contact_email, platform: r.platform, appVersion: r.app_version,
      fromUser: !!r.user_id, testerName: r.tester_name ?? null, status: r.status, notes: r.admin_notes, createdAt: r.created_at,
      photos: await Promise.all(keys.map((k) => feedbackPhotoUrl(ctx, k))),
    });
  }
  return json(out);
});
route('POST', '/api/panel/problemy', async (ctx) => {
  await requireAdmin(ctx);
  const b = await body<{ id?: number; status?: string; notes?: string }>(ctx.request);
  if (!['nowe', 'w_toku', 'zamkniete'].includes(String(b.status))) fail('NEXO_INVALID_STATUS');
  const r = await ctx.env.DB.prepare('UPDATE feedback SET status = ?, admin_notes = ? WHERE id = ?').bind(b.status, String(b.notes ?? '').trim().slice(0, 2000) || null, Number(b.id)).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND');
  return json({ ok: true });
});

route('GET', '/api/panel/testerzy', async (ctx) => {
  await requireAdmin(ctx);
  // 5.12.2026: do „Zarządzania testerami” – ostatnia aktywność (strona /testy albo aplikacja), konto, liczba wiadomości i zgłoszeń
  const { results } = await ctx.env.DB.prepare(`SELECT t.id, t.name, t.platform, t.device, t.city, t.motivation, t.status, t.admin_notes, t.created_at, t.muted,
       t.last_active_at, t.password_hash IS NOT NULL AS has_password,
       (SELECT p.display_name FROM profiles p WHERE p.tester_id = t.id ORDER BY p.created_at LIMIT 1) AS account_name,
       (SELECT p.id FROM profiles p WHERE p.tester_id = t.id ORDER BY p.created_at LIMIT 1) AS account_id,
       (SELECT MAX(p.last_active_at) FROM profiles p WHERE p.tester_id = t.id) AS account_active,
       (SELECT COUNT(*) FROM profiles p WHERE p.tester_id = t.id) AS accounts,
       (SELECT COUNT(*) FROM access_codes c WHERE c.tester_id = t.id AND c.used_at IS NOT NULL) AS joined,
       (SELECT COUNT(*) FROM group_messages g WHERE g.tester_id = t.id) AS chat_messages,
       (SELECT COUNT(*) FROM feedback f WHERE f.tester_id = t.id) AS reports,
       (SELECT COUNT(*) FROM private_messages pm WHERE pm.tester_id = t.id AND pm.sender = 'tester' AND pm.id > t.private_admin_read) AS private_unread
     FROM testers t ORDER BY t.created_at DESC LIMIT 2000`).all<Record<string, string | number | null>>();
  const later = (a: string | number | null, b: string | number | null) => (a && b ? (String(a) > String(b) ? a : b) : a ?? b ?? null);
  return json(results.map((r) => ({
    id: r.id, name: r.name, platform: r.platform, device: r.device, city: r.city, motivation: r.motivation,
    status: r.status, notes: r.admin_notes, createdAt: r.created_at,
    joined: Number(r.accounts) > 0 || Number(r.joined) > 0, accountName: r.account_name ?? null, accountId: r.account_id ?? null, muted: !!r.muted,
    lastActive: later(r.last_active_at, r.account_active), lastActiveTesty: r.last_active_at ?? null, lastActiveApp: r.account_active ?? null,
    hasPassword: !!r.has_password, chatMessages: Number(r.chat_messages), reports: Number(r.reports), privateUnread: Number(r.private_unread ?? 0),
  })));
});
route('POST', '/api/panel/testerzy', async (ctx) => {
  await requireAdmin(ctx);
  const b = await body<{ id?: number; status?: string; notes?: string }>(ctx.request);
  if (!['nowy', 'zaproszony', 'aktywny', 'odrzucony'].includes(String(b.status))) fail('NEXO_INVALID_STATUS');
  const r = await ctx.env.DB.prepare('UPDATE testers SET status = ?, admin_notes = ? WHERE id = ?').bind(b.status, String(b.notes ?? '').trim().slice(0, 2000) || null, Number(b.id)).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND');
  return json({ ok: true });
});

// Profile na Nexo (5.12.2026): podgląd wszystkich kont w panelu – zdjęcie, imię, wiek, miasto, opis, zainteresowania,
// stan konta, kiedy ostatnio aktywne i liczby (decyzje, dopasowania, wiadomości, zgłoszenia). Bez płci i tego,
// kogo ktoś szuka (zaszyfrowane dane szczególne, RODO art. 9 – panel ich nie odszyfrowuje).
route('GET', '/api/panel/profile', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare(`SELECT p.id, p.display_name, p.bio, p.city, p.photo_key, p.status, p.onboarding_step, p.verified,
       p.created_at, p.last_seen, p.last_active_at, p.joined_via, p.lang, t.name AS tester_name, pp.birthdate, q.tags,
       (SELECT COUNT(*) FROM decisions d WHERE d.actor_id = p.id AND d.decision = 'approve') AS yes_count,
       (SELECT COUNT(*) FROM decisions d WHERE d.actor_id = p.id AND d.decision <> 'approve') AS no_count,
       (SELECT COUNT(*) FROM matches m WHERE m.user_a = p.id OR m.user_b = p.id) AS matches,
       (SELECT COUNT(*) FROM messages ms WHERE ms.sender_id = p.id) AS messages,
       (SELECT COUNT(*) FROM reports r WHERE r.reported_id = p.id) AS reported
     FROM profiles p LEFT JOIN testers t ON t.id = p.tester_id LEFT JOIN profile_private pp ON pp.user_id = p.id
     LEFT JOIN quiz_responses q ON q.user_id = p.id
     ORDER BY COALESCE(p.last_active_at, p.created_at) DESC LIMIT 1000`).all<Record<string, string | number | null>>();
  const out = [];
  for (const r of results) {
    out.push({
      id: r.id, name: r.display_name ?? null, bio: r.bio ?? null, city: r.city ?? null, age: r.birthdate ? ageOn(String(r.birthdate), ctx.now) : null,
      photoUrl: await photoUrl(ctx, String(r.id), (r.photo_key as string | null) ?? null), status: r.status, step: r.onboarding_step, verified: !!r.verified,
      createdAt: r.created_at, lastActive: r.last_active_at ?? r.last_seen ?? null, joinedVia: r.joined_via ?? null, testerName: r.tester_name ?? null,
      lang: r.lang ?? 'pl', tags: parseJson<string[]>(r.tags as string | null, []),
      yes: Number(r.yes_count), no: Number(r.no_count), matches: Number(r.matches), messages: Number(r.messages), reported: Number(r.reported),
    });
  }
  return json(out);
});

// Usunięcie osoby z zapisu do testów (3.12.2026): zapis, przepustki, wiadomości na czatach. Konto w aplikacji zostaje
// (tylko traci powiązanie z zapisem), zgłoszenia błędów zostają bez imienia.
route('POST', '/api/panel/testerzy/usun', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const id = Number((await body<{ id?: number }>(ctx.request)).id);
  if (!(await db.prepare('SELECT 1 FROM testers WHERE id = ?').bind(id).first())) fail('NEXO_NOT_FOUND', 404);
  await dropGroupPhotos(ctx, 'tester_id = ?', id);
  await dropPrivatePhotos(ctx, 'tester_id = ?', id);
  await db.batch([
    db.prepare('DELETE FROM group_messages WHERE tester_id = ?').bind(id),
    db.prepare('DELETE FROM private_messages WHERE tester_id = ?').bind(id),
    db.prepare('DELETE FROM tester_sessions WHERE tester_id = ?').bind(id),
    db.prepare('DELETE FROM web_push WHERE tester_id = ?').bind(id),
    db.prepare('UPDATE profiles SET tester_id = NULL WHERE tester_id = ?').bind(id),
    db.prepare('UPDATE feedback SET tester_id = NULL WHERE tester_id = ?').bind(id),
    db.prepare('UPDATE access_codes SET tester_id = NULL WHERE tester_id = ?').bind(id),
    db.prepare('DELETE FROM testers WHERE id = ?').bind(id),
  ]);
  return json({ ok: true });
});

// Usunięcie WSZYSTKICH kont (np. po testach przed startem). Zostają zapisy testerów i zgłoszenia problemów.
export const WIPE_CONFIRM = 'USUŃ WSZYSTKIE KONTA';
route('POST', '/api/panel/usun-wszystkie-konta', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  if ((await body<{ confirm?: string }>(ctx.request)).confirm !== WIPE_CONFIRM) fail('NEXO_CONFIRM_REQUIRED');
  const { results: rows } = await db.prepare('SELECT photo_key, photo_keys FROM profiles WHERE photo_key IS NOT NULL OR photo_keys IS NOT NULL').all<{ photo_key: string | null; photo_keys: string | null }>();
  const { results: selfies } = await db.prepare('SELECT selfie_key FROM verifications WHERE selfie_key IS NOT NULL').all<{ selfie_key: string }>();
  const results = [...rows.flatMap(allPhotoKeys), ...selfies.map((s) => s.selfie_key)];
  if (ctx.env.ZDJECIA) for (let i = 0; i < results.length; i += 500) await ctx.env.ZDJECIA.delete(results.slice(i, i + 500)).catch(() => undefined);
  const count = (await db.prepare('SELECT COUNT(*) AS n FROM profiles').first<{ n: number }>())?.n ?? 0;
  await db.batch([
    ...['sessions', 'profile_private', 'sensitive_attributes', 'consents', 'quiz_responses', 'training_swipes', 'preference_models',
      'suggestions', 'decisions', 'messages', 'matches', 'blocks', 'reports', 'moderation_queue', 'push_tokens', 'looks', 'verifications', 'profiles']
      .map((tbl) => db.prepare(`DELETE FROM ${tbl}`)),
    db.prepare('UPDATE feedback SET user_id = NULL'),
  ]);
  return json({ deleted: count });
});

// Zamknięte testy: przełącznik rejestracji.
route('POST', '/api/panel/rejestracja', async (ctx) => {
  await requireAdmin(ctx);
  const { open } = await body<{ open?: boolean }>(ctx.request);
  await setSetting(ctx.env.DB, 'rejestracja', open ? 'otwarta' : 'zamknieta');
  return json({ open: !!open });
});

// Wyłączenie strony: aplikacja, nabór i API dla użytkowników odpowiadają NEXO_OFFLINE; panel działa dalej.
route('POST', '/api/panel/strona', async (ctx) => {
  await requireAdmin(ctx);
  const { offline } = await body<{ offline?: boolean }>(ctx.request);
  await setSetting(ctx.env.DB, 'strona', offline ? 'wylaczona' : 'wlaczona');
  return json({ offline: !!offline });
});

// Wspólny kod testerów (3.12.2026): jeden kod dla wszystkich, wielokrotny, widoczny w panelu. Konta nim założone
// mają joined_via = 'wspolny'. „Nowy kod” unieważnia poprzedni (konta zostają).
async function testerCode(ctx: Ctx, renew = false): Promise<string> {
  let code = renew ? null : await setting(ctx.env.DB, 'kod_testow');
  if (!code) {
    code = newAccessCode();
    await setSetting(ctx.env.DB, 'kod_testow', code);
  }
  return code;
}
async function testerCodeOut(ctx: Ctx, code: string) {
  const db = ctx.env.DB;
  const { results } = await db.prepare(`SELECT p.id, p.display_name, p.status, p.created_at, t.name AS tester_name FROM profiles p
     LEFT JOIN testers t ON t.id = p.tester_id WHERE p.joined_via = 'wspolny' ORDER BY p.created_at DESC LIMIT 1000`)
    .all<{ id: string; display_name: string | null; status: string; created_at: string; tester_name: string | null }>();
  const total = (await db.prepare('SELECT COUNT(*) AS n FROM profiles').first<{ n: number }>())?.n ?? 0;
  return {
    code, total, count: results.length,
    accounts: results.map((r) => ({ id: r.id, name: r.display_name, status: r.status, createdAt: r.created_at, testerName: r.tester_name })),
  };
}
route('GET', '/api/panel/kod-testow', async (ctx) => {
  await requireAdmin(ctx);
  return json(await testerCodeOut(ctx, await testerCode(ctx)));
});
route('POST', '/api/panel/kod-testow', async (ctx) => {
  await requireAdmin(ctx);
  return json(await testerCodeOut(ctx, await testerCode(ctx, true)));
});

// ---------------------------------------------------------------------------
// Powiadomienia na telefon przez przeglądarkę (Web Push, 5.12.2026): testerzy dostają wiadomości moderatora
// z czatu, właściciel (panel) – wiadomości testerów, nowe zapisy, zgłoszenia błędów, zgłoszone osoby i selfie.
// subscription: obiekt PushSubscription z przeglądarki (toJSON), null = wyłącz na tym urządzeniu.
// ---------------------------------------------------------------------------

route('GET', '/api/push/klucz', async (ctx) => json({ key: (await vapidKeys(ctx.env.DB)).publicKey }));
async function savePush(ctx: Ctx, kind: 'tester' | 'admin', testerId: number | null) {
  const b = await body<{ subscription?: Parameters<typeof validSubscription>[0]; endpoint?: string; test?: boolean }>(ctx.request);
  const db = ctx.env.DB;
  // próbne powiadomienie (jak na stronie fotograficznej): na urządzenia tego testera albo właściciela, z odpowiedzią usługi push
  if (b.test) {
    const results = await notify(ctx, kind, { title: 'Nexo · próbne powiadomienie', body: 'Tak będą wyglądać powiadomienia na tym telefonie. ✨', url: kind === 'admin' ? '/admin' : '/testy' },
      kind === 'tester' ? { onlyTester: testerId! } : {});
    return json({ sent: results.filter((r) => r.status >= 200 && r.status < 300).length, results });
  }
  if (b.subscription === null || b.subscription === undefined) {
    if (typeof b.endpoint === 'string') await db.prepare('DELETE FROM web_push WHERE endpoint = ? AND kind = ?').bind(b.endpoint, kind).run();
    return json({ ok: true, on: false });
  }
  const sub = validSubscription(b.subscription);
  if (!sub) fail('NEXO_PUSH_INVALID');
  await db.prepare(`INSERT INTO web_push (endpoint, kind, tester_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (endpoint, kind) DO UPDATE SET tester_id = excluded.tester_id, p256dh = excluded.p256dh, auth = excluded.auth`)
    .bind(sub!.endpoint, kind, testerId, sub!.p256dh, sub!.auth, ctx.now.toISOString()).run();
  return json({ ok: true, on: true });
}
route('POST', '/api/tester/push', async (ctx) => savePush(ctx, 'tester', (await requireTester(ctx)).id));
route('POST', '/api/panel/push', async (ctx) => {
  await requireAdmin(ctx);
  return savePush(ctx, 'admin', null);
});

// Wspólny czat testerów – strona panelu (moderator pisze jako „Nexo”).
route('GET', '/api/panel/grupa', async (ctx) => {
  await requireAdmin(ctx);
  return json(await groupMessages(ctx, Number(ctx.url.searchParams.get('po') ?? 0) || 0, null));
});
route('POST', '/api/panel/grupa', async (ctx) => {
  await requireAdmin(ctx);
  const { text, keys } = await groupMessageInput(ctx, 'n');
  await ctx.env.DB.prepare("INSERT INTO group_messages (tester_id, sender, body, photo_keys, created_at) VALUES (NULL, 'admin', ?, ?, ?)")
    .bind(text, keys.length ? JSON.stringify(keys) : null, ctx.now.toISOString()).run();
  ctx.waitUntil(notify(ctx, 'tester', { title: 'Nexo · czat testerów', body: [keys.length ? photoNote(keys) : '', text].filter(Boolean).join(' · '), url: '/testy' }).catch(() => undefined));
  return json({ ok: true });
});
route('POST', '/api/panel/grupa/zdjecie', async (ctx) => {
  await requireAdmin(ctx);
  return json({ key: await saveGroupPhoto(ctx, 'n') });
});

// Prywatne rozmowy – strona panelu (7.12.2026). Lista: osoby, z którymi jest rozmowa, od najnowszej wiadomości.
route('GET', '/api/panel/prywatne', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare(`SELECT t.id, t.name, COUNT(p.id) AS total,
      SUM(CASE WHEN p.sender = 'tester' AND p.id > t.private_admin_read THEN 1 ELSE 0 END) AS unread, MAX(p.id) AS last_id
    FROM private_messages p JOIN testers t ON t.id = p.tester_id GROUP BY t.id ORDER BY last_id DESC`).all<{ id: number; name: string; total: number; unread: number | null; last_id: number }>();
  const out = [];
  for (const r of results) {
    const last = await ctx.env.DB.prepare('SELECT sender, body, photo_keys, created_at FROM private_messages WHERE id = ?').bind(r.last_id).first<{ sender: string; body: string; photo_keys: string | null; created_at: string }>();
    const photos = parseJson<string[]>(last?.photo_keys ?? null, []).length;
    out.push({ testerId: r.id, name: r.name, total: Number(r.total), unread: Number(r.unread ?? 0),
      last: last ? { from: last.sender, body: last.body || (photos ? photoNote(new Array(photos).fill('')) : ''), createdAt: last.created_at } : null });
  }
  return json(out);
});
async function panelTester(ctx: Ctx, id: number) {
  const t = await ctx.env.DB.prepare('SELECT id, name FROM testers WHERE id = ?').bind(id).first<{ id: number; name: string }>();
  if (!t) fail('NEXO_NOT_FOUND', 404);
  return t!;
}
route('GET', '/api/panel/prywatne/rozmowa', async (ctx) => {
  await requireAdmin(ctx);
  const t = await panelTester(ctx, Number(ctx.url.searchParams.get('tester')));
  return json(await privateMessages(ctx, t.id, t.name, 'admin', Number(ctx.url.searchParams.get('po') ?? 0) || 0));
});
route('POST', '/api/panel/prywatne', async (ctx) => {
  await requireAdmin(ctx);
  const t = await panelTester(ctx, Number(ctx.url.searchParams.get('tester')));
  const { text, keys } = await sendPrivate(ctx, t.id, 'admin', 'n');
  ctx.waitUntil(notify(ctx, 'tester', { title: 'Nexo · wiadomość prywatna', body: [keys.length ? photoNote(keys) : '', text].filter(Boolean).join(' · '), url: '/testy' }, { onlyTester: t.id }).catch(() => undefined));
  return json({ ok: true });
});
route('POST', '/api/panel/prywatne/przeczytane', async (ctx) => {
  await requireAdmin(ctx);
  const t = await panelTester(ctx, Number((await body<{ testerId?: number }>(ctx.request)).testerId));
  await ctx.env.DB.prepare('UPDATE testers SET private_admin_read = MAX(private_admin_read, (SELECT COALESCE(MAX(id), 0) FROM private_messages WHERE tester_id = ?)) WHERE id = ?').bind(t.id, t.id).run();
  return json({ ok: true });
});
route('POST', '/api/panel/prywatne/usun', async (ctx) => {
  await requireAdmin(ctx);
  const id = Number((await body<{ id?: number }>(ctx.request)).id);
  await dropPrivatePhotos(ctx, 'id = ?', id);
  const r = await ctx.env.DB.prepare('DELETE FROM private_messages WHERE id = ?').bind(id).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND', 404);
  return json({ ok: true });
});

// Moderacja wspólnego czatu (3.12.2026): usunięcie wiadomości i wyciszenie osoby (nadal czyta, nie może pisać).
route('POST', '/api/panel/grupa/usun', async (ctx) => {
  await requireAdmin(ctx);
  const id = Number((await body<{ id?: number }>(ctx.request)).id);
  await dropGroupPhotos(ctx, 'id = ?', id);
  const r = await ctx.env.DB.prepare('DELETE FROM group_messages WHERE id = ?').bind(id).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND', 404);
  return json({ ok: true });
});
// Nowe hasło testera (4.12.2026) – moderator przekazuje je osobie, która zapomniała swojego; stare wejścia zostają.
route('POST', '/api/panel/testerzy/haslo', async (ctx) => {
  await requireAdmin(ctx);
  const password = newTempPassword();
  const r = await ctx.env.DB.prepare('UPDATE testers SET password_hash = ? WHERE id = ?').bind(await hashPassword(ctx.env.CODE_PEPPER, password), Number((await body<{ id?: number }>(ctx.request)).id)).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND', 404);
  return json({ password });
});
route('POST', '/api/panel/testerzy/wycisz', async (ctx) => {
  await requireAdmin(ctx);
  const b = await body<{ id?: number; muted?: boolean }>(ctx.request);
  const r = await ctx.env.DB.prepare('UPDATE testers SET muted = ? WHERE id = ?').bind(b.muted ? 1 : 0, Number(b.id)).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND', 404);
  return json({ ok: true, muted: !!b.muted });
});

// Weryfikacja selfie w panelu: selfie obok zdjęcia profilu; „Potwierdź” daje znaczek, „Odrzuć” – osoba może spróbować ponownie.
route('GET', '/api/panel/weryfikacje', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare(
    `SELECT v.user_id, v.selfie_key, v.created_at, p.display_name, p.photo_key FROM verifications v JOIN profiles p ON p.id = v.user_id
     WHERE v.status = 'pending' ORDER BY v.created_at`,
  ).all<{ user_id: string; selfie_key: string | null; created_at: string; display_name: string | null; photo_key: string | null }>();
  const out = [];
  for (const r of results) {
    out.push({ userId: r.user_id, name: r.display_name, createdAt: r.created_at, photoUrl: await photoUrl(ctx, r.user_id, r.photo_key), selfieUrl: await photoUrl(ctx, r.user_id, r.selfie_key) });
  }
  return json(out);
});
route('POST', '/api/panel/weryfikacje', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const b = await body<{ userId?: string; approve?: boolean }>(ctx.request);
  const uid = String(b.userId ?? '');
  const v = await db.prepare("SELECT selfie_key FROM verifications WHERE user_id = ? AND status = 'pending'").bind(uid).first<{ selfie_key: string | null }>();
  if (!v) fail('NEXO_NOT_FOUND', 404);
  await db.batch([
    db.prepare('UPDATE verifications SET status = ?, selfie_key = NULL, reviewed_at = ? WHERE user_id = ?').bind(b.approve ? 'approved' : 'rejected', ctx.now.toISOString(), uid),
    db.prepare('UPDATE profiles SET verified = ? WHERE id = ?').bind(b.approve ? 1 : 0, uid),
  ]);
  if (v!.selfie_key && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(v!.selfie_key).catch(() => undefined);
  return json({ ok: true });
});

// Licznik „Dziś” (4.12.2026): ile osób weszło do aplikacji, decyzji, dopasowań, wiadomości i nowych kont – dziś i wczoraj (doba w Polsce).
route('GET', '/api/panel/dzis', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const todayStart = warsawDayStartIso(ctx.now);
  const yesterdayStart = warsawDayStartIso(new Date(Date.parse(todayStart) - 3600000));
  const count = async (sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).first<{ n: number }>())?.n ?? 0;
  const day = async (from: string, to: string, date: string) => ({
    osoby: await count('SELECT COUNT(*) AS n FROM profiles WHERE last_seen = ?', date),
    decyzje: await count('SELECT COUNT(*) AS n FROM decisions WHERE created_at >= ? AND created_at < ?', from, to),
    dopasowania: await count('SELECT COUNT(*) AS n FROM matches WHERE created_at >= ? AND created_at < ?', from, to),
    wiadomosci: await count('SELECT COUNT(*) AS n FROM messages WHERE created_at >= ? AND created_at < ?', from, to),
    noweKonta: await count('SELECT COUNT(*) AS n FROM profiles WHERE created_at >= ? AND created_at < ?', from, to),
  });
  return json({
    dzis: await day(todayStart, '9999', warsawDate(ctx.now)),
    wczoraj: await day(yesterdayStart, todayStart, warsawDate(new Date(yesterdayStart))),
    wszystkieKonta: await count("SELECT COUNT(*) AS n FROM profiles WHERE status = 'active'"),
  });
});

// Błędy z telefonów (10.12.2026): pogrupowane po treści i ekranie – ile razy, u ilu osób, kiedy ostatnio, na czym.
route('GET', '/api/panel/bledy', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare(`SELECT kind, message, screen, COUNT(*) AS n,
      COUNT(DISTINCT COALESCE(user_id, 't' || tester_id, device)) AS people, MAX(created_at) AS last, MIN(created_at) AS first,
      (SELECT device FROM client_errors c2 WHERE c2.message = c.message AND COALESCE(c2.screen, '') = COALESCE(c.screen, '') ORDER BY id DESC LIMIT 1) AS device,
      (SELECT version FROM client_errors c3 WHERE c3.message = c.message AND COALESCE(c3.screen, '') = COALESCE(c.screen, '') ORDER BY id DESC LIMIT 1) AS version
    FROM client_errors c GROUP BY kind, message, screen ORDER BY last DESC LIMIT 100`)
    .all<{ kind: string; message: string; screen: string | null; n: number; people: number; last: string; first: string; device: string | null; version: string | null }>();
  return json(results.map((r) => ({ kind: r.kind, message: r.message, screen: r.screen, count: r.n, people: r.people, last: r.last, first: r.first, device: r.device, version: r.version })));
});
route('POST', '/api/panel/bledy/wyczysc', async (ctx) => {
  await requireAdmin(ctx);
  const b = await body<{ message?: string; screen?: string | null }>(ctx.request);
  if (b.message) await ctx.env.DB.prepare("DELETE FROM client_errors WHERE message = ? AND COALESCE(screen, '') = ?").bind(String(b.message), String(b.screen ?? '')).run();
  else await ctx.env.DB.prepare('DELETE FROM client_errors').run();
  return json({ ok: true });
});

/**
 * Lejek (10.12.2026): ile kont doszło do każdego kroku – od założenia przez quiz i pierwszą decyzję po pierwszą wiadomość.
 * Wszystkie konta w bazie (usunięte wypadają); obok: aktywne w ostatnich 7 dniach.
 */
route('GET', '/api/panel/lejek', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const count = async (sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).first<{ n: number }>())?.n ?? 0;
  return json({
    steps: [
      { key: 'konto', label: 'Założone konto', n: await count('SELECT COUNT(*) AS n FROM profiles') },
      { key: 'wiek', label: 'Wiek i zgody', n: await count('SELECT COUNT(*) AS n FROM profile_private pp JOIN profiles p ON p.id = pp.user_id') },
      { key: 'profil', label: 'Profil (imię, płeć, kogo szuka)', n: await count('SELECT COUNT(*) AS n FROM sensitive_attributes s JOIN profiles p ON p.id = s.user_id') },
      { key: 'quiz', label: 'Quiz', n: await count('SELECT COUNT(*) AS n FROM quiz_responses q JOIN profiles p ON p.id = q.user_id') },
      { key: 'aktywne', label: 'Koniec rejestracji', n: await count("SELECT COUNT(*) AS n FROM profiles WHERE onboarding_step = 'done'") },
      { key: 'decyzja', label: 'Pierwsza decyzja (tak/nie)', n: await count('SELECT COUNT(DISTINCT d.actor_id) AS n FROM decisions d JOIN profiles p ON p.id = d.actor_id') },
      { key: 'dopasowanie', label: 'Pierwsze dopasowanie', n: await count('SELECT COUNT(*) AS n FROM profiles p WHERE EXISTS (SELECT 1 FROM matches m WHERE m.user_a = p.id OR m.user_b = p.id)') },
      { key: 'wiadomosc', label: 'Pierwsza wiadomość', n: await count('SELECT COUNT(DISTINCT x.sender_id) AS n FROM messages x JOIN profiles p ON p.id = x.sender_id') },
    ],
    aktywni7: await count('SELECT COUNT(*) AS n FROM profiles WHERE last_seen >= ?', warsawDate(new Date(ctx.now.getTime() - 6 * 864e5))),
    przerwa: await count('SELECT COUNT(*) AS n FROM profiles WHERE on_break = 1'),
  });
});

// Lista przed premierą (4.12.2026): stan rzeczy do włączenia i do przejrzenia przed 1.04.2027.
route('GET', '/api/panel/premiera', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const count = async (sql: string) => (await db.prepare(sql).first<{ n: number }>())?.n ?? 0;
  return json({
    stronaWlaczona: !(await siteOffline(db)),
    rejestracjaOtwarta: await registrationOpen(db),
    karencja: await graceOn(ctx),
    zgloszoneOsoby: await count("SELECT COUNT(*) AS n FROM moderation_queue WHERE status = 'open'"),
    weryfikacje: await count("SELECT COUNT(*) AS n FROM verifications WHERE status = 'pending'"),
    noweBledy: await count("SELECT COUNT(*) AS n FROM feedback WHERE status = 'nowe'"),
  });
});
route('POST', '/api/panel/karencja', async (ctx) => {
  await requireAdmin(ctx);
  const on = !!(await body<{ on?: boolean }>(ctx.request)).on;
  await setSetting(ctx.env.DB, 'karencja', on ? 'wlaczona' : 'wylaczona');
  return json({ ok: true, karencja: on });
});

// Statystyki do panelu (bez danych osobowych).
route('GET', '/api/panel/statystyki', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const count = async (sql: string) => (await db.prepare(sql).first<{ n: number }>())?.n ?? 0;
  return json({
    konta: await count('SELECT COUNT(*) AS n FROM profiles'),
    aktywne: await count("SELECT COUNT(*) AS n FROM profiles WHERE status = 'active'"),
    iskry: await count('SELECT COUNT(*) AS n FROM matches'),
    wiadomosci: await count('SELECT COUNT(*) AS n FROM messages'),
    usuniete: await count('SELECT COUNT(*) AS n FROM deletion_log'),
  });
});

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
