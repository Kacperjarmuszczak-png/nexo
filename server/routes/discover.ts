import { rankCandidates } from '../../shared/matching/index.ts';
import { DISCOVER_BATCH, isBlockedBetween, requireUser, route } from '../core';
import { body, fail, json } from '../lib';
import { type SuggestionRow, candidatesFor, cardsFor, excludedIds, insertSuggestions, loadPool, recomputeModel, sendPush, suggestionCards, topUp } from '../matching';
import { type Ctx } from '../types';

// ---------------------------------------------------------------------------
// Odkrywaj, Oczekujące, decyzje
// ---------------------------------------------------------------------------

export async function activeMe(ctx: Ctx, uid: string) {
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
export async function applyDecision(ctx: Ctx, uid: string, target: string, decision: 'approve' | 'reject'): Promise<string | null> {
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
export async function secondChanceOk(ctx: Ctx, uid: string, target: string): Promise<boolean> {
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
