import { DEMO_MODE } from '../config';
import { demoApi } from './demo';
import { withCache } from './cache';
import { withPreview } from './preview';
import { remoteApi } from './remote';
import type { NexoApi } from './types';

// Na prawdziwej stronie dokładamy profil podglądowy (Szymon) – w demo jest już w danych przykładowych.
export const api: NexoApi = withCache(DEMO_MODE ? demoApi : withPreview(remoteApi));
export * from './types';
export { toNexoError } from './errors';
export { peekCard, peekDiscover, peekMessages, peekPending, peekSpark, peekSparkWith, peekSparks } from './cache';
