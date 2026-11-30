import { DEMO_MODE } from '../config';
import { demoApi } from './demo';
import { withPreview } from './preview';
import { remoteApi } from './remote';
import type { NexoApi } from './types';

// Na prawdziwej stronie dokładamy profil podglądowy (Szymon) – w demo jest już w danych przykładowych.
export const api: NexoApi = DEMO_MODE ? demoApi : withPreview(remoteApi);
export * from './types';
export { toNexoError } from './errors';
