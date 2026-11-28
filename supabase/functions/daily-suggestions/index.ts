// Wywoływane raz dziennie przez pg_cron (nagłówek x-cron-secret). Uczy modele na nowo i zapisuje propozycje do „Oczekujących”.
import { adminClient, json, preflight, sendPush } from '../_shared/deno/client.ts';
import { loadExcluded, loadPool, recomputeModel } from '../_shared/deno/pool.ts';
import { rankCandidates } from '../_shared/matching/index.ts';

const PER_DAY = 5;
const MIN_SCORE = 55;

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'unauthorized' }, 401);

  const admin = adminClient();
  const today = new Date().toISOString().slice(0, 10);

  // Wczorajsze niezatwierdzone propozycje wygasają (osoba może wrócić w Odkrywaj).
  await admin.from('suggestions').update({ status: 'expired' }).eq('kind', 'daily').eq('status', 'pending').lt('batch_date', today);
  await admin.from('suggestions').delete().eq('status', 'expired').lt('batch_date', today);

  let pool = await loadPool(admin);
  for (const entry of pool) await recomputeModel(admin, entry.person.id);
  pool = await loadPool(admin);

  const notified: string[] = [];
  for (const me of pool) {
    const excluded = await loadExcluded(admin, me.person.id);
    const { data: existing } = await admin.from('suggestions').select('candidate_id').eq('user_id', me.person.id);
    for (const e of existing ?? []) excluded.add(e.candidate_id);

    const ranked = rankCandidates(me.person, me.model, pool, { excluded, limit: PER_DAY, minScore: MIN_SCORE });
    if (ranked.length === 0) continue;
    const { error } = await admin.from('suggestions').insert(
      ranked.map((r) => ({
        user_id: me.person.id, candidate_id: r.id, kind: 'daily', score: r.score, breakdown: r.breakdown, shared_tags: r.sharedTags, batch_date: today,
      })),
    );
    if (!error) notified.push(me.person.id);
  }

  await sendPush(admin, notified, 'Nexo', 'Masz nowe propozycje w Oczekujących.', { screen: 'pending' });
  return json({ users: pool.length, notified: notified.length });
});
