import { type Gender, LAUNCH_GRACE_MS, type LearningSignal, type MatchPerson, type PreferenceModel, isGender, isVisibleAsCandidate, learnPreferences, neutralModel, rankCandidates, shapeFromAnswers, toVector, trainingProfileById } from '../shared/matching/index.ts';
import { cleanPrompts } from '../shared/profilePrompts.ts';
import { EXPIRE_DAYS, MIN_SCORE, NEXT_SUGGESTION_MIN, PENDING_CAP, PUSH_EVERY_HOURS, SECOND_SUGGESTION_MIN, SWEEP_EVERY_MIN, isBlockedBetween, photoUrl, photoUrls, setSetting, setting } from './core';
import { ageOn, body, decrypt, parseJson, warsawDate } from './lib';
import { DATE_CHECK_HOURS, QUIET_DAYS, QUIET_MAX_DAYS, respectfulOf } from './routes/chat';
import { ERRORS_KEEP_DAYS } from './routes/feedback';
import { type Ctx, type D1Database } from './types';
import { notify, notifyUsers } from './webpush';

// ---------------------------------------------------------------------------
// Algorytm: pula, wykluczenia, model preferencji
// ---------------------------------------------------------------------------

/** onBreak – tryb przerwy (10.12.2026): osoba nie dostaje nowych propozycji i nikomu jej nie proponujemy. */
export interface PoolEntry { person: MatchPerson; model: PreferenceModel; onBreak?: boolean }

export async function loadPool(ctx: Ctx): Promise<PoolEntry[]> {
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

export async function excludedIds(db: D1Database, uid: string): Promise<Set<string>> {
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
export async function recomputeModel(ctx: Ctx, uid: string): Promise<PreferenceModel | null> {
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

export async function insertSuggestions(ctx: Ctx, uid: string, kind: 'daily' | 'discover', ranked: ReturnType<typeof rankCandidates>) {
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
export async function graceOn(ctx: Ctx): Promise<boolean> {
  const c = ctx as Ctx & { karencja?: boolean };
  if (c.karencja === undefined) c.karencja = (await setting(ctx.env.DB, 'karencja')) === 'wlaczona';
  return c.karencja;
}
export async function candidatesFor(ctx: Ctx, pool: PoolEntry[]): Promise<PoolEntry[]> {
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
export async function topUp(ctx: Ctx, me: PoolEntry, pool: PoolEntry[]): Promise<number> {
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

/** Powiadomienia: Expo Push (aplikacja natywna) i od 12.12.2026 Web Push (wersja webowa, `notifyUsers`). */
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
export async function rememberLang(ctx: Ctx, uid: string, current: unknown) {
  const lang = ctx.request.headers.get('X-Nexo-Lang');
  if ((lang === 'pl' || lang === 'es') && lang !== current) await ctx.env.DB.prepare('UPDATE profiles SET lang = ? WHERE id = ?').bind(lang, uid).run();
}

export async function sendPush(ctx: Ctx, userIds: string[], title: string, text: string, data: Record<string, unknown> = {}) {
  if (!userIds.length) return;
  const { results } = await ctx.env.DB.prepare(`SELECT t.token, p.lang FROM push_tokens t LEFT JOIN profiles p ON p.id = t.user_id WHERE t.user_id IN (${userIds.map(() => '?').join(',')})`).bind(...userIds).all<{ token: string; lang: string | null }>();
  const messages = results.filter((t) => t.token.startsWith('ExponentPushToken')).map((t) => ({ to: t.token, title: pushText(title, t.lang), body: pushText(text, t.lang), data, sound: 'default' }));
  for (let i = 0; i < messages.length; i += 100) {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(messages.slice(i, i + 100)),
    }).catch(() => undefined);
  }
  // wersja webowa (12.12.2026): te same teksty przez Web Push
  await notifyUsers(ctx, userIds, (lang) => ({ title: pushText(title, lang), body: pushText(text, lang), url: pushUrl(data) })).catch(() => undefined);
}

/** Adres w aplikacji webowej dla danych powiadomienia (te same, które dostaje aplikacja natywna). */
export function pushUrl(data: Record<string, unknown>): string {
  if (data.screen === 'spark' && typeof data.matchId === 'string') return `/spark/${encodeURIComponent(data.matchId)}`;
  if (data.screen === 'pending') return '/pending';
  if (data.screen === 'sparks') return '/sparks';
  return '/discover';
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
export async function nudgeQuiet(ctx: Ctx) {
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
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10, h = n % 100;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}
export async function weeklySummary(ctx: Ctx, pool: PoolEntry[]) {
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
    if (!(await db.prepare("SELECT 1 FROM push_tokens WHERE user_id = ? UNION ALL SELECT 1 FROM web_push WHERE kind = 'user' AND user_id = ? LIMIT 1").bind(uid, uid).first())) continue;
    const pending = (await db.prepare("SELECT COUNT(*) AS n FROM suggestions WHERE user_id = ? AND kind = 'daily' AND status = 'pending'").bind(uid).first<{ n: number }>())?.n ?? 0;
    const matches = (await db.prepare('SELECT COUNT(*) AS n FROM matches WHERE (user_a = ? OR user_b = ?) AND created_at >= ?').bind(uid, uid, weekAgo).first<{ n: number }>())?.n ?? 0;
    await db.prepare('UPDATE profile_private SET last_weekly_push_at = ? WHERE user_id = ?').bind(ctx.now.toISOString(), uid).run();
    if (!pending && !matches) continue;
    const pct = Math.round(me.model.confidence * 100);
    await sendPushRaw(ctx, uid, r?.lang === 'es' ? 'Tu semana en Nexo' : 'Twój tydzień w Nexo', weeklyText(r?.lang, { pending, matches, pct }), { screen: pending ? 'pending' : 'sparks' });
  }
}
/** Powiadomienie z gotowym tekstem (już w języku osoby – bez tłumaczenia przez PUSH_ES). */
export async function sendPushRaw(ctx: Ctx, uid: string, title: string, text: string, data: Record<string, unknown>) {
  const { results } = await ctx.env.DB.prepare('SELECT token FROM push_tokens WHERE user_id = ?').bind(uid).all<{ token: string }>();
  const messages = results.filter((t) => t.token.startsWith('ExponentPushToken')).map((t) => ({ to: t.token, title, body: text, data, sound: 'default' }));
  if (messages.length) {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(messages),
    }).catch(() => undefined);
  }
  await notifyUsers(ctx, [uid], () => ({ title, body: text, url: pushUrl(data) })).catch(() => undefined);
}

/** „Wszystko OK?” po randce: DATE_CHECK_HOURS po umówionej godzinie jedno powiadomienie (pytanie czeka też w aplikacji). */
export async function askAfterDates(ctx: Ctx) {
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

export interface SuggestionRow { candidate_id: string; score: number; breakdown: string; shared_tags: string; looks_matched?: string | null }

export async function cardsFor(ctx: Ctx, rows: SuggestionRow[], uid?: string) {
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
export async function suggestionCards(ctx: Ctx, uid: string, kind: 'daily' | 'discover') {
  const { results } = await ctx.env.DB.prepare(
    `SELECT s.candidate_id, s.score, s.breakdown, s.shared_tags, s.looks_matched FROM suggestions s
     WHERE s.user_id = ? AND s.kind = ? AND s.status = 'pending'
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = s.user_id AND b.blocked_id = s.candidate_id) OR (b.blocker_id = s.candidate_id AND b.blocked_id = s.user_id))
       AND NOT EXISTS (SELECT 1 FROM profiles x WHERE x.id = s.candidate_id AND x.on_break = 1)
     ORDER BY s.score DESC`,
  ).bind(uid, kind).all<SuggestionRow>();
  return cardsFor(ctx, results, uid);
}
