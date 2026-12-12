/**
 * Profil podglądowy na prawdziwej stronie: „Szymon” (t-m09, zdjęcia udostępnione za zgodą – src/components/faces.ts).
 * Nie ma go w bazie – dokłada go aplikacja: zawsze w Odkrywaj (po decyzji wraca) i jako stała rozmowa w Czatach.
 * „Tak” dla niego pokazuje animację „¡Es un match!” (dopasowanie) – można ją obejrzeć na prawdziwej stronie.
 * Decyzje i wiadomości z nim zostają na tym urządzeniu i nie trafiają na serwer.
 * Znika po „Zablokuj” albo zgłoszeniu (też tylko na tym urządzeniu) i u wszystkich, gdy panel go wyłączy
 * (karta „Przed premierą” → „Profil przykładowy”, 12.12.2026; stan przychodzi z /api/status).
 */
import {
  GENDERS,
  TRAINING_PROFILES,
  ageFromBirthdate,
  neutralModel,
  rankCandidates,
  shapeFromAnswers,
  toVector,
  type MatchPerson,
  type PreferenceModel,
} from '../matching';
import type { Card, FoundApp, Me, Message, NexoApi, Spark } from './types';
import { t } from '../../i18n';
import { blobUrl, liveDate, localExtras, withReaction } from './local';
import { toNexoError } from './errors';
import { GOODBYE_LEN, GOODBYES } from '../../../shared/goodbye';

const fail = (code: string): never => { throw toNexoError(new Error(code)); };

export const PREVIEW_ID = 'demo-t-m09';
export const PREVIEW_MATCH = 'match-demo-t-m09';
const STORAGE_KEY = 'nexo-podglad-v1';
const PREVIEW_SENDER = PREVIEW_ID;
/** Pytanie dnia i „Idę na randkę” z Szymonem – też tylko na urządzeniu. */
const extras = localExtras('nexo-podglad-extra-v1');

const profile = TRAINING_PROFILES.find((p) => p.id === 't-m09')!;
const previewPerson: MatchPerson = {
  id: PREVIEW_ID, status: 'active', gender: profile.gender, seeking: [...GENDERS],
  age: profile.age, minAge: 18, maxAge: 99, answers: profile.answers, tags: profile.tags,
};
const previewPool = [{ person: previewPerson, model: neutralModel(toVector(profile.answers)) }];
const hue = profile.hue;

const REPLIES = [
  'Cześć! Miło, że się udało 😊',
  'Też tak mam! Opowiesz coś więcej?',
  'Haha, dobre. Jak minął Ci dzień?',
  'Lubię nasze tempo. Bez pośpiechu.',
];

interface PreviewState { hidden: boolean; messages: Message[]; foundByMe: boolean; foundApp: FoundApp | null; foundConfirmed: boolean; ended?: string | null }
const fresh = (): PreviewState => ({ hidden: false, messages: [], foundByMe: false, foundApp: null, foundConfirmed: false });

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

/** Wyłączony w panelu (12.12.2026) – pamiętane na urządzeniu, żeby po starcie nie mignął, zanim odpowie /api/status. */
const OFF_KEY = 'nexo-przyklad-wylaczony';
let disabled = (() => {
  try {
    return storage()?.getItem(OFF_KEY) === '1';
  } catch {
    return false;
  }
})();
export function setPreviewDisabled(off: boolean) {
  disabled = off;
  try {
    if (off) storage()?.setItem(OFF_KEY, '1');
    else storage()?.removeItem(OFF_KEY);
  } catch {
    // bez pamięci – stan tylko do przeładowania
  }
}
const gone = () => state.hidden || disabled;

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
let typingUntil = 0;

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
  const mine = shapeFromAnswers(me?.answers);
  const them = shapeFromAnswers(profile.answers);
  return { id: PREVIEW_ID, name: profile.name, age: profile.age, bio: profile.bio, city: profile.city, photoUrl: null, hue, score, breakdown, sharedTags, looksMatched,
    shape: mine && them ? { me: mine, them } : undefined };
}

function previewSpark(me: Me | null): Spark {
  const meId = me?.id ?? null;
  return {
    matchId: PREVIEW_MATCH, otherId: PREVIEW_ID, name: profile.name, photoUrl: null, hue,
    status: 'active',
    // 7.12.2026: procent przy osobie na liście Czatów (dawniej tylko na ekranie „Podobieństwo”)
    score: me?.answers ? previewCard(me).score : null,
    foundRequestBy: state.foundByMe && meId ? meId : null,
    foundApp: state.foundApp,
    foundConfirmed: state.foundConfirmed,
    date: extras.date(PREVIEW_MATCH),
    ended: state.ended ? { byMe: true, at: state.ended } : null,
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
      // Przerwa (10.12.2026): Odkrywaj pusty – bez profilu podglądowego.
      if (gone() || (await me())?.onBreak) return cards;
      return [...cards.filter((c) => !isPreview(c.id)), previewCard(await me())];
    },
    async getCard(userId) {
      if (isPreview(userId)) return gone() ? null : previewCard(await me());
      return base.getCard(userId);
    },
    // Decyzja nie trafia na serwer, a profil wraca do Odkrywaj przy kolejnym wczytaniu.
    // „Tak” = dopasowanie: pokazuje animację „¡Es un match!” i prowadzi do stałej rozmowy z nim (o ile nie zablokowany).
    async decide(userId, decision) {
      if (isPreview(userId)) return { matchId: decision === 'approve' && !gone() ? PREVIEW_MATCH : null };
      return base.decide(userId, decision);
    },
    // Decyzja o profilu podglądowym nie trafia na serwer, więc i cofnięcie jest tylko lokalne.
    async undoDecision(userId) {
      if (isPreview(userId)) return;
      return base.undoDecision(userId);
    },

    async listSparks() {
      const sparks = await base.listSparks();
      if (gone()) return sparks;
      return [...sparks, previewSpark(await me())];
    },
    async listMessages(matchId) {
      return isPreviewMatch(matchId) ? state.messages : base.listMessages(matchId);
    },
    // Profil podglądowy „czyta” od razu i „pisze” do odpowiedzi.
    async chatState(matchId) {
      if (!isPreviewMatch(matchId)) return base.chatState(matchId);
      return { readUpTo: state.messages.at(-1)?.id ?? null, typing: Date.now() < typingUntil };
    },
    // „Zakończ z szacunkiem” z profilem podglądowym: pożegnanie na urządzeniu; „Usuń z listy” zaczyna rozmowę od nowa (Szymon zostaje do wypróbowania).
    async endChat(matchId, goodbye) {
      if (!isPreviewMatch(matchId)) return base.endChat(matchId, goodbye);
      if (state.ended) fail('NEXO_CHAT_CLOSED');
      const text = goodbye.text?.trim() || GOODBYES[goodbye.preset ?? -1];
      if (!text || text.length > GOODBYE_LEN) fail('NEXO_INVALID_MESSAGE');
      state.ended = new Date().toISOString();
      emit({ id: `p${Date.now()}`, matchId, senderId: (await me())?.id ?? 'ja', body: text, kind: 'goodbye', createdAt: state.ended });
    },
    async hideChat(matchId) {
      if (!isPreviewMatch(matchId)) return base.hideChat(matchId);
      state.messages = [];
      state.ended = null;
      save();
    },
    // Wyspa na żywo: Szymon „pisze” i randka z nim – z pamięci urządzenia, reszta z serwera.
    async liveStatus() {
      // Bez serwera (błąd sieci, stara wersja API) randka i „pisze…” z Szymonem i tak mają się pokazać.
      const live = await base.liveStatus().catch(() => ({ typing: null, date: null, pending: 0 }));
      if (gone() || state.ended) return live;
      const plan = extras.date(PREVIEW_MATCH);
      return {
        ...live,
        typing: live.typing ?? (Date.now() < typingUntil ? { matchId: PREVIEW_MATCH, name: profile.name } : null),
        date: live.date ?? (plan && liveDate(plan) ? { matchId: PREVIEW_MATCH, name: profile.name, place: plan.place, at: plan.at, ask: plan.ask } : null),
      };
    },
    async setTyping(matchId) {
      if (!isPreviewMatch(matchId)) return base.setTyping(matchId);
    },
    // Rozmowa z profilem podglądowym jest tylko na urządzeniu – nie liczy się do nieprzeczytanych.
    async markRead(matchId) {
      if (!isPreviewMatch(matchId)) return base.markRead(matchId);
    },
    async sendMessage(matchId, body) {
      if (!isPreviewMatch(matchId)) return base.sendMessage(matchId, body);
      if (state.ended) fail('NEXO_CHAT_CLOSED');
      const meId = (await me())?.id ?? 'ja';
      emit({ id: `p${Date.now()}`, matchId, senderId: meId, body, createdAt: new Date().toISOString() });
      const n = state.messages.length;
      // „pisze…” do chwili odpowiedzi (10.12.2026)
      typingUntil = Date.now() + 3000;
      setTimeout(() => emit({ id: `p${Date.now()}r`, matchId, senderId: PREVIEW_SENDER, body: t(REPLIES[n % REPLIES.length]), createdAt: new Date().toISOString() }), 3000);
    },
    subscribeMessages(matchId, cb) {
      if (!isPreviewMatch(matchId)) return base.subscribeMessages(matchId, cb);
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },

    async react(matchId, messageId, emoji) {
      if (!isPreviewMatch(matchId)) return base.react(matchId, messageId, emoji);
      state.messages = withReaction(state.messages, messageId, emoji);
      save();
    },
    async sendVoice(matchId, audio, ms) {
      if (!isPreviewMatch(matchId)) return base.sendVoice(matchId, audio, ms);
      const meId = (await me())?.id ?? 'ja';
      emit({ id: `p${Date.now()}`, matchId, senderId: meId, body: '', kind: 'voice', audioUrl: await blobUrl(audio), audioMs: ms, createdAt: new Date().toISOString() });
      setTimeout(() => emit({ id: `p${Date.now()}r`, matchId, senderId: PREVIEW_SENDER, body: t('Masz fajny głos 😊'), createdAt: new Date().toISOString() }), 1400);
    },
    async getPairQuestion(matchId) {
      return isPreviewMatch(matchId) ? extras.pair(matchId) : base.getPairQuestion(matchId);
    },
    async answerPairQuestion(matchId, answer) {
      return isPreviewMatch(matchId) ? extras.answerPair(matchId, answer) : base.answerPairQuestion(matchId, answer);
    },
    async planDate(matchId, place, at) {
      return isPreviewMatch(matchId) ? extras.planDate(matchId, place, at) : base.planDate(matchId, place, at);
    },
    async answerDate(id, answer) {
      if (id.startsWith('d')) return extras.answerDate(id);
      return base.answerDate(id, answer);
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
    // „Znaleźliśmy się” z profilem podglądowym: Szymon po chwili potwierdza przejście (tylko na tym urządzeniu).
    async requestFoundEachOther(matchId, app) {
      if (!isPreviewMatch(matchId)) return base.requestFoundEachOther(matchId, app);
      state.foundByMe = true;
      state.foundApp = app;
      state.foundConfirmed = false;
      save();
      setTimeout(() => {
        if (state.foundByMe) {
          state.foundConfirmed = true;
          save();
        }
      }, 1500);
    },
    async cancelFoundEachOther(matchId) {
      if (!isPreviewMatch(matchId)) return base.cancelFoundEachOther(matchId);
      state.foundByMe = false;
      state.foundApp = null;
      state.foundConfirmed = false;
      save();
    },
    async confirmFoundEachOther(matchId) {
      if (!isPreviewMatch(matchId)) return base.confirmFoundEachOther(matchId);
    },

    async signOut() {
      await base.signOut();
      reset();
      extras.reset();
    },
    async deleteAccount() {
      await base.deleteAccount();
      reset();
      extras.reset();
    },
  };
}
