// Cloudflare Pages Functions: każde zapytanie /api/... trafia do server/app.ts.
import { handle } from '../../server/app';
import type { Env } from '../../server/types';

export const onRequest = (context: { request: Request; env: Env; waitUntil: (p: Promise<unknown>) => void }) =>
  handle(context.request, context.env, (p) => context.waitUntil(p));
