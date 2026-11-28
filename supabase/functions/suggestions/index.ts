// Propozycje do „Oczekujących” – na bieżąco.
// - pg_cron co 5 minut (nagłówek x-cron-secret): uzupełnia propozycje wszystkim aktywnym osobom,
// - aplikacja (JWT użytkownika) przy otwarciu Oczekujących: przelicza model i szuka od razu dla tej osoby.
// Osoby młodsze niż godzina od założenia konta nie są nikomu proponowane (karencja w rankCandidates).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { adminClient, json, preflight, sendPush, userIdFrom } from '../_shared/deno/client.ts';
import { loadExcluded, loadPool, recomputeModel, type PoolEntry } from '../_shared/deno/pool.ts';
import { rankCandidates } from '../_shared/matching/index.ts';

/** Ile propozycji może jednocześnie czekać na decyzję. */
const PENDING_CAP = 10;
const MIN_SCORE = 55;
/** Niezatwierdzone propozycje wygasają po tygodniu (osoba może wrócić później). */
const EXPIRE_DAYS = 7;
/** Push o nowych propozycjach najwyżej raz na tyle godzin. */
const PUSH_EVERY_HOURS = 6;

async function topUp(admin: SupabaseClient, me: PoolEntry, pool: PoolEntry[], now: Date): Promise<number> {
  const { data: pending } = await admin.from('suggestions').select('candidate_id').eq('user_id', me.person.id).eq('kind', 'daily').eq('status', 'pending');
  const free = PENDING_CAP - (pending?.length ?? 0);
  if (free <= 0) return 0;

  const excluded = await loadExcluded(admin, me.person.id);
  const { data: existing } = await admin.from('suggestions').select('candidate_id').eq('user_id', me.person.id);
  for (const e of existing ?? []) excluded.add(e.candidate_id);

  const ranked = rankCandidates(me.person, me.model, pool, { excluded, limit: free, minScore: MIN_SCORE, now });
  if (ranked.length === 0) return 0;
  const { error } = await admin.from('suggestions').insert(
    ranked.map((r) => ({
      user_id: me.person.id, candidate_id: r.id, kind: 'daily', score: r.score, breakdown: r.breakdown, shared_tags: r.sharedTags,
      batch_date: now.toISOString().slice(0, 10),
    })),
  );
  return error ? 0 : ranked.length;
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const admin = adminClient();
  const now = new Date();
  const secret = Deno.env.get('CRON_SECRET');
  const fromCron = !!secret && req.headers.get('x-cron-secret') === secret;

  if (!fromCron) {
    // Tryb użytkownika: tylko dla zalogowanej osoby, od razu.
    const uid = await userIdFrom(req, admin);
    if (!uid) return json({ error: 'unauthorized' }, 401);
    await recomputeModel(admin, uid);
    const pool = await loadPool(admin);
    const me = pool.find((p) => p.person.id === uid);
    if (!me) return json({ error: 'account_not_active' }, 403);
    return json({ added: await topUp(admin, me, pool, now) });
  }

  // Tryb cron: sprzątanie i uzupełnianie dla wszystkich.
  const cutoff = new Date(now.getTime() - EXPIRE_DAYS * 864e5).toISOString().slice(0, 10);
  await admin.from('suggestions').delete().eq('kind', 'daily').eq('status', 'pending').lt('batch_date', cutoff);

  const pool = await loadPool(admin);
  const gotNew: string[] = [];
  for (const me of pool) {
    if ((await topUp(admin, me, pool, now)) > 0) gotNew.push(me.person.id);
  }

  // Powiadomienia z umiarem: tylko osoby, którym od dawna nic nie wysłaliśmy.
  const since = new Date(now.getTime() - PUSH_EVERY_HOURS * 36e5).toISOString();
  const { data: recent } = await admin.from('profile_private').select('user_id').in('user_id', gotNew).gt('last_suggestion_push_at', since);
  const skip = new Set((recent ?? []).map((r: { user_id: string }) => r.user_id));
  const notify = gotNew.filter((id) => !skip.has(id));
  if (notify.length > 0) {
    await sendPush(admin, notify, 'Nexo', 'Nexo znalazł nowe osoby, które mają podobnie.', { screen: 'pending' });
    await admin.from('profile_private').update({ last_suggestion_push_at: now.toISOString() }).in('user_id', notify);
  }
  return json({ users: pool.length, withNew: gotNew.length, notified: notify.length });
});
