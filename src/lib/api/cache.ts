/**
 * Pamięć ostatnich odpowiedzi (karty, pary, wiadomości) – ekran otwiera się od razu z tym, co już znamy,
 * a świeże dane dochodzą w tle. Dzięki temu przy wejściu w czat czy profil nie miga pusty stan („Ładowanie…”).
 */
import type { Card, Message, NexoApi, Spark } from './types';
import { forgetScreen } from '../lastScreen';

const cards = new Map<string, Card>();
let sparks: Spark[] | null = null;
const messages = new Map<string, Message[]>();
let discover: Card[] | null = null;
let pending: Card[] | null = null;

export const peekCard = (id: string) => cards.get(id) ?? null;
/** Ostatnia lista Odkrywaj bez osób, o których już zdecydowano. */
export const peekDiscover = () => discover;
export const peekPending = () => pending;
export const peekSpark = (matchId: string) => sparks?.find((s) => s.matchId === matchId) ?? null;
export const peekSparkWith = (userId: string) => sparks?.find((s) => s.otherId === userId) ?? null;
export const peekSparks = () => sparks;
export const peekMessages = (matchId: string) => messages.get(matchId) ?? null;

const keep = (list: Card[]) => {
  for (const c of list) cards.set(c.id, c);
  return list;
};

export function withCache(base: NexoApi): NexoApi {
  return {
    ...base,
    async getDiscover() {
      discover = keep(await base.getDiscover());
      return discover;
    },
    async decide(userId, decision) {
      if (discover) discover = discover.filter((c) => c.id !== userId);
      if (pending) pending = pending.filter((c) => c.id !== userId);
      return base.decide(userId, decision);
    },
    async getPending() {
      pending = keep(await base.getPending());
      return pending;
    },
    async getCard(id) {
      const c = await base.getCard(id);
      if (c) cards.set(id, c);
      return c;
    },
    async listSparks() {
      sparks = await base.listSparks();
      return sparks;
    },
    async listMessages(matchId) {
      const list = await base.listMessages(matchId);
      messages.set(matchId, list);
      return list;
    },
    async signOut() {
      cards.clear(); messages.clear(); sparks = null; discover = null; pending = null;
      forgetScreen();
      return base.signOut();
    },
    async deleteAccount() {
      cards.clear(); messages.clear(); sparks = null; discover = null; pending = null;
      forgetScreen();
      return base.deleteAccount();
    },
  };
}
