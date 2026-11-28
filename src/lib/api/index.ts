import { DEMO_MODE } from '../config';
import { demoApi } from './demo';
import { remoteApi } from './remote';
import type { NexoApi } from './types';

export const api: NexoApi = DEMO_MODE ? demoApi : remoteApi;
export * from './types';
export { toNexoError } from './errors';
