// POST /functions/v1/discover – karty do zakładki Odkrywaj (ranking na żądanie).
import { adminClient, json, preflight, userIdFrom } from '../_shared/deno/client.ts';
import { loadExcluded, loadPool } from '../_shared/deno/pool.ts';
import { rankCandidates } from '../_shared/matching/index.ts';

const BATCH = 10;

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const admin = adminClient();
  const uid = await userIdFrom(req, admin);
  if (!uid) return json({ error: 'unauthorized' }, 401);

  const pool = await loadPool(admin);
  const me = pool.find((p) => p.person.id === uid);
  if (!me) return json({ error: 'account_not_active' }, 403);

  const excluded = await loadExcluded(admin, uid);
  // Nie dublujemy osób czekających w „Oczekujących”.
  const { data: pending } = await admin.from('suggestions').select('candidate_id').eq('user_id', uid).eq('kind', 'daily').eq('status', 'pending');
  for (const p of pending ?? []) excluded.add(p.candidate_id);

  const ranked = rankCandidates(me.person, me.model, pool, { excluded, limit: BATCH });
  if (ranked.length > 0) {
    const { error } = await admin.from('suggestions').upsert(
      ranked.map((r) => ({ user_id: uid, candidate_id: r.id, kind: 'discover', score: r.score, breakdown: r.breakdown, shared_tags: r.sharedTags })),
      { onConflict: 'user_id,candidate_id', ignoreDuplicates: true },
    );
    if (error) throw error;
  }
  return json({ count: ranked.length });
});
