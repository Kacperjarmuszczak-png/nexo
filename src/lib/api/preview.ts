/**
 * Profil podglądowy na prawdziwej stronie: „Szymon” (t-m09, zdjęcia udostępnione za zgodą – src/components/faces.ts).
 * Nie ma go w bazie – dokłada go aplikacja: zawsze w Odkrywaj (po decyzji wraca) i jako stała rozmowa w Czatach.
 * Decyzje, zasady i wiadomości z nim zostają na tym urządzeniu i nie trafiają na serwer.
 * Znika tylko po „Zablokuj” albo zgłoszeniu (też tylko na tym urządzeniu).
 */
import {
  GENDERS,
  TRAINING_PROFILES,
  ageFromBirthdate,
  mergeRules,
  neutralModel,
  normalizeRules,
  rankCandidates,
  toVector,
  type ConversationRules,
  type MatchPerson,
  type PreferenceModel,
} from '../matching';
import type { Card, Me, Message, NexoApi, Spark } from './types';

export const PREVIEW_ID = 'demo-t-m09';
export const PREVIEW_MATCH = 'match-demo-t-m09';
const STORAGE_KEY = 'nexo-podglad-v1';
const PREVIEW_SENDER = PREVIEW_ID;

const profile = TRAINING_PROFILES.find((p) => p.id === 't-m09')!;
const previewPerson: MatchPerson = {
  id: PREVIEW_ID, status: 'active', gender: profile.gender, seeking: [...GENDERS],
  age: profile.age, minAge: 18, maxAge: 99, answers: profile.answers, tags: profile.tags,
};
const previewPool = [{ person: previewPerson, model: neutralModel(toVector(profile.answers)) }];
const hue = profile.hue;

/** Zasady drugiej strony – stałe, jak w demo. */
const THEIR_RULES: ConversationRules = { tempo: 'swobodnie', photos: true, video: false, voice: true, socials: false, night: true, exes: false, heavyTopics: false, meet: 'po_rozmowie' };
const REPLIES = [
  'Cześć! Miło, że się udało 😊',
  'Też tak mam! Opowiesz coś więcej?',
  'Haha, dobre. Jak minął Ci dzień?',
  'Lubię nasze tempo. Bez pośpiechu.',
];

interface PreviewState { hidden: boolean; myRules: ConversationRules | null; messages: Message[]; foundByMe: boolean }
const fresh = (): PreviewState => ({ hidden: false, myRules: null, messages: [], foundByMe: false });

function storage(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

let state: PreviewState = (() => {
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    return raw ? { ...fresh(), ...JSON.parse(raw) } : fresh();
  } catch {
    return fresh();
  }
})();

function save() {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // brak miejsca lub zablokowany magazyn – profil działa dalej w pamięci
  }
}

function reset() {
  state = fresh();
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    // bez znaczenia
  }
}

const listeners = new Set<(m: Message) => void>();
const isPreview = (id: string) => id === PREVIEW_ID;
const isPreviewMatch = (id: string) => id === PREVIEW_MATCH;

/** Karta z procentem iskry liczonym tym samym algorytmem co na serwerze (Twoje odpowiedzi i gust). */
function previewCard(me: Me | null): Card {
  let score = 0;
  let breakdown = {} as Card['breakdown'];
  let sharedTags: string[] = [];
  let looksMatched: string[] | undefined;
  if (me?.answers) {
    let age = 25;
    try {
      if (me.birthdate) age = ageFromBirthdate(me.birthdate);
    } catch {
      // zostaje wiek domyślny – tylko do liczenia
    }
    const mePerson: MatchPerson = {
      id: me.id, status: 'active', gender: me.gender ?? 'inna', seeking: [...GENDERS], age, minAge: 18, maxAge: 99,
      answers: me.answers, tags: me.tags, looks: me.looks, lookPrefs: me.lookPrefs,
    };
    const self = toVector(me.answers);
    const model: PreferenceModel = me.target
      ? { target: me.target, weights: self.map(() => 1), likedTags: me.likedTags, confidence: me.confidence, samples: me.samples }
      : neutralModel(self);
    const [r] = rankCandidates(mePerson, model, previewPool, {});
    if (r) ({ score, breakdown, sharedTags, looksMatched } = r);
  }
  return { id: PREVIEW_ID, name: profile.name, age: profile.age, bio: profile.bio, city: profile.city, photoUrl: null, hue, score, breakdown, sharedTags, looksMatched };
}

function previewSpark(meId: string | null): Spark {
  const active = !!state.myRules;
  return {
    matchId: PREVIEW_MATCH, otherId: PREVIEW_ID, name: profile.name, photoUrl: null, hue,
    status: active ? 'active' : 'rules_pending', myRulesSet: active,
    rules: state.myRules ? mergeRules(state.myRules, THEIR_RULES) : null,
    myRules: state.myRules ? normalizeRules(state.myRules) : null,
    theirRules: active ? THEIR_RULES : null,
    score: null,
    foundRequestBy: state.foundByMe && meId ? meId : null,
  };
}

function emit(m: Message) {
  state.messages = [...state.messages, m];
  save();
  listeners.forEach((cb) => cb(m));
}

/** Dokłada profil podglądowy do prawdziwego API (nie zmienia niczego na serwerze). */
export function withPreview(base: NexoApi): NexoApi {
  const me = () => base.getMe().catch(() => null);
  return {
    ...base,

    async getDiscover() {
      const cards = await base.getDiscover();
      if (state.hidden) return cards;
      return [...cards.filter((c) => !isPreview(c.id)), previewCard(await me())];
    },
    async getCard(userId) {
      if (isPreview(userId)) return state.hidden ? null : previewCard(await me());
      return base.getCard(userId);
    },
    // Decyzja nie trafia na serwer, a profil wraca do Odkrywaj przy kolejnym wczytaniu.
    async decide(userId, decision) {
      if (isPreview(userId)) return { matchId: null };
      return base.decide(userId, decision);
    },

    async listSparks() {
      const sparks = await base.listSparks();
      if (state.hidden) return sparks;
      return [...sparks, previewSpark((await me())?.id ?? null)];
    },
    async setRules(matchId, rules) {
      if (!isPreviewMatch(matchId)) return base.setRules(matchId, rules);
      state.myRules = rules;
      save();
      return 'active';
    },
    async listMessages(matchId) {
      return isPreviewMatch(matchId) ? state.messages : base.listMessages(matchId);
    },
    async sendMessage(matchId, body) {
      if (!isPreviewMatch(matchId)) return base.sendMessage(matchId, body);
      const meId = (await me())?.id ?? 'ja';
      emit({ id: `p${Date.now()}`, matchId, senderId: meId, body, createdAt: new Date().toISOString() });
      const n = state.messages.length;
      setTimeout(() => emit({ id: `p${Date.now()}r`, matchId, senderId: PREVIEW_SENDER, body: REPLIES[n % REPLIES.length], createdAt: new Date().toISOString() }), 1200);
    },
    subscribeMessages(matchId, cb) {
      if (!isPreviewMatch(matchId)) return base.subscribeMessages(matchId, cb);
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },

    async report(userId, matchId, reason, details) {
      if (!isPreview(userId)) return base.report(userId, matchId, reason, details);
      state.hidden = true;
      save();
    },
    async block(userId) {
      if (!isPreview(userId)) return base.block(userId);
      state.hidden = true;
      save();
    },
    // Profil podglądowy nie odpowiada na „Znaleźliśmy się” – można tylko zaproponować i cofnąć.
    async requestFoundEachOther(matchId) {
      if (!isPreviewMatch(matchId)) return base.requestFoundEachOther(matchId);
      state.foundByMe = true;
      save();
    },
    async cancelFoundEachOther(matchId) {
      if (!isPreviewMatch(matchId)) return base.cancelFoundEachOther(matchId);
      state.foundByMe = false;
      save();
    },
    async confirmFoundEachOther(matchId) {
      if (!isPreviewMatch(matchId)) return base.confirmFoundEachOther(matchId);
    },

    async signOut() {
      await base.signOut();
      reset();
    },
    async deleteAccount() {
      await base.deleteAccount();
      reset();
    },
  };
}
