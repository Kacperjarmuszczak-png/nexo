// POST /functions/v1/learn – przelicza model preferencji zalogowanej osoby (po treningu lub decyzjach).
import { adminClient, json, preflight, userIdFrom } from '../_shared/deno/client.ts';
import { recomputeModel } from '../_shared/deno/pool.ts';

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const admin = adminClient();
  const uid = await userIdFrom(req, admin);
  if (!uid) return json({ error: 'unauthorized' }, 401);

  const model = await recomputeModel(admin, uid);
  if (!model) return json({ error: 'quiz_required' }, 400);
  return json({ confidence: model.confidence, samples: model.samples });
});
