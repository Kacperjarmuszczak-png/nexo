/**
 * Prawdziwe API Nexo na Cloudflare (server/app.ts, adresy /api/...).
 * Sesja: token w bezpiecznym magazynie (Keychain/Keystore na telefonie, localStorage na webie).
 * Hasło panelu moderatora też trzymamy tylko na tym urządzeniu.
 */
import * as ImageManipulator from 'expo-image-manipulator';
import { API_URL, LEGAL_VERSION } from '../config';
import { seedFromString } from '../matching';
import { secureStorage } from '../secureStorage';
import { reportSiteOffline } from '../siteStatus';
import { disablePush } from '../webPush';
import { createPasskey, getPasskey, type PasskeyCreateOptions } from '../passkey';
import { setPreviewDisabled } from './preview';
import { toNexoError } from './errors';
import { getLang } from '../../i18n';
import type { AdminFunnel, ChatState, LiveStatus, ClientErrorGroup, DatePlan, PairQuestionState, AdminProfile, AdminToday, LaunchChecklist, VerificationItem, VerificationStatus, AdminStats, TesterChat, TesterChatMessage, PrivateThread, Card, Consent, FeedbackItem, FeedbackMedia, Me, Message, ModerationItem, NexoApi, Spark, TesterCodeInfo, TesterSignup, PushTestResult, PasskeyInfo, PhotoReviewItem, IslandPrefs } from './types';

const TOKEN_KEY = 'nexo-token';
const ADMIN_KEY = 'nexo-panel';
/** Przepustka do czatu osoby zapisanej na testy (tylko to urządzenie). */
const TESTER_KEY = 'nexo-tester';
const POLL_MS = 3000;

let token: string | null | undefined;
const authListeners = new Set<() => void>();

async function getToken(): Promise<string | null> {
  if (token === undefined) token = await secureStorage.getItem(TOKEN_KEY).catch(() => null);
  return token ?? null;
}
async function setToken(t: string | null) {
  token = t;
  if (t) await secureStorage.setItem(TOKEN_KEY, t);
  else await secureStorage.removeItem(TOKEN_KEY).catch(() => undefined);
  authListeners.forEach((cb) => cb());
}

const abs = (path: string | null) => (path && path.startsWith('/') ? `${API_URL}${path}` : path);
const hueOf = (id: string) => seedFromString(id) % 360;

async function request<T>(method: string, path: string, data?: unknown, extra: Record<string, string> = {}): Promise<T> {
  // Język aplikacji – serwer zapamiętuje go przy koncie i wysyła w nim powiadomienia (4.12.2026).
  const headers: Record<string, string> = { 'X-Nexo-Lang': getLang(), ...extra };
  const t = await getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  let payload: BodyInit | undefined;
  if (data instanceof ArrayBuffer) {
    headers['Content-Type'] = extra['Content-Type'] ?? 'image/jpeg';
    payload = data;
  } else if (data !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(data);
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method, headers, body: payload });
  } catch {
    throw toNexoError(new Error('NEXO_NETWORK'));
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    // wygasła lub unieważniona sesja (np. nowy kod na innym urządzeniu) – wylogowanie
    if (res.status === 401 && out?.blad === 'NEXO_AUTH_REQUIRED' && t) await setToken(null);
    if (out?.blad === 'NEXO_OFFLINE') reportSiteOffline(true);
    throw toNexoError(new Error(out?.blad ?? 'NEXO_SERVER'));
  }
  return out as T;
}
const get = <T>(path: string) => request<T>('GET', path);
const post = <T = unknown>(path: string, data: unknown = {}) => request<T>('POST', path, data);

const withHue = <T extends { photoUrl: string | null }>(c: T & { id?: string; otherId?: string }) => ({ ...c, photoUrl: abs(c.photoUrl), hue: hueOf(c.otherId ?? c.id ?? '') });

/** Zdjęcie na czat testerów: ponowne kodowanie do JPEG (bez metadanych, m.in. lokalizacji) i zmniejszenie. */
async function chatJpeg(uri: string): Promise<ArrayBuffer> {
  const img = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1280 } }], { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG });
  return (await fetch(img.uri)).arrayBuffer();
}
const withAudio = (m: Message): Message => (m.audioUrl ? { ...m, audioUrl: abs(m.audioUrl) } : m);
const withChatPhoto = (m: TesterChatMessage): TesterChatMessage => ({ ...m, photos: (m.photos ?? []).map((u) => abs(u) ?? u) });

async function adminKey(): Promise<string | null> {
  return secureStorage.getItem(ADMIN_KEY).catch(() => null);
}
async function admin<T>(method: string, path: string, data?: unknown): Promise<T> {
  return request<T>(method, `/api/panel/${path}`, data, { 'X-Admin-Key': (await adminKey()) ?? '' });
}

export const remoteApi: NexoApi = {
  demo: false,

  async registrationOpen() {
    return (await get<{ open: boolean }>('/api/rejestracja')).open;
  },
  async siteOffline() {
    const r = await get<{ wylaczona: boolean; przyklad?: boolean }>('/api/status');
    // profil przykładowy (Szymon) włączany i wyłączany w panelu (12.12.2026)
    if (typeof r.przyklad === 'boolean') setPreviewDisabled(!r.przyklad);
    return r.wylaczona;
  },
  async createAccount(access) {
    // przepustka z zapisu do testów na tym urządzeniu – panel widzi, że ta osoba ma już konto
    const tt = await secureStorage.getItem(TESTER_KEY).catch(() => null);
    const r = await request<{ code: string; token: string }>('POST', '/api/konto/nowe', { access }, tt ? { 'X-Tester-Token': tt } : {});
    await setToken(r.token);
    return r.code;
  },
  async signInWithCode(code) {
    const r = await post<{ token: string }>('/api/konto/wejdz', { code });
    await setToken(r.token);
  },
  async newAccountCode() {
    const r = await post<{ code: string; token: string }>('/api/konto/nowy-kod');
    await setToken(r.token);
    return r.code;
  },
  async signInWithPasskey() {
    const ch = await post<{ challenge: string; rpId: string }>('/api/klucze-dostepu/wyzwanie');
    const r = await post<{ token: string }>('/api/klucze-dostepu/wejdz', await getPasskey(ch));
    await setToken(r.token);
  },
  async passkeys() {
    return get<PasskeyInfo[]>('/api/klucze-dostepu');
  },
  async addPasskey() {
    const opts = await post<PasskeyCreateOptions>('/api/klucze-dostepu/opcje');
    await post('/api/klucze-dostepu/dodaj', await createPasskey(opts));
  },
  async removePasskey(id) {
    await post('/api/klucze-dostepu/usun', { id });
  },
  async signOut() {
    // ta przeglądarka nie dostaje już powiadomień wylogowanego konta
    await disablePush('user', (sub, endpoint) => remoteApi.webPush(sub, endpoint)).catch(() => undefined);
    await post('/api/konto/wyjdz').catch(() => undefined);
    await setToken(null);
  },
  async hasSession() {
    return !!(await getToken());
  },
  onAuthChange(cb) {
    authListeners.add(cb);
    return () => authListeners.delete(cb);
  },

  async getMe() {
    if (!(await getToken())) return null;
    const me = await get<Me>('/api/ja');
    return { ...me, photoUrl: abs(me.photoUrl) };
  },
  async saveProfilePrompts(prompts) {
    await post('/api/pytania-profilu', { prompts });
  },
  async setBreak(on) {
    await post('/api/przerwa', { on });
  },
  async saveIsland(prefs) {
    return (await post<{ island: IslandPrefs }>('/api/wyspa', prefs)).island;
  },
  async exportMyData() {
    return get<unknown>('/api/moje-dane');
  },
  async reportClientError(e) {
    // Bez rzucania – zgłoszenie błędu nie może samo wywołać kolejnego.
    const tt = await secureStorage.getItem(TESTER_KEY).catch(() => null);
    await request('POST', '/api/blad', e, tt ? { 'X-Tester-Token': tt } : {}).catch(() => undefined);
  },
  async chatState(matchId) {
    return get<ChatState>(`/api/rozmowa-stan?match=${encodeURIComponent(matchId)}`);
  },
  async setTyping(matchId) {
    await post('/api/pisze', { matchId }).catch(() => undefined);
  },
  async endChat(matchId, goodbye) {
    await post('/api/zakoncz-rozmowe', { matchId, ...goodbye });
  },
  async hideChat(matchId) {
    await post('/api/schowaj-rozmowe', { matchId });
  },
  async addPhoto(uri) {
    // Jak przy głównym zdjęciu: ponowne kodowanie do JPEG usuwa metadane EXIF (m.in. lokalizację GPS).
    const img = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1080 } }], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });
    return (await post<{ photos: string[] }>('/api/zdjecia', await (await fetch(img.uri)).arrayBuffer())).photos;
  },
  async changePhoto(index, action) {
    return (await post<{ photos: string[] }>('/api/zdjecia/zmien', { index, action })).photos;
  },
  async liveStatus() {
    return get<LiveStatus>('/api/na-zywo');
  },
  async submitAgeAndConsents({ birthdate, specialCategory, ageDeclaration }) {
    await post('/api/wiek', { birthdate, specialCategory, ageDeclaration, version: LEGAL_VERSION });
  },
  async saveProfile(input) {
    if (input.photoUri) {
      // Ponowne kodowanie do JPEG usuwa metadane EXIF (m.in. lokalizację GPS).
      const img = await ImageManipulator.manipulateAsync(input.photoUri, [{ resize: { width: 1080 } }], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });
      await post('/api/zdjecie', await (await fetch(img.uri)).arrayBuffer());
    }
    await post('/api/profil', {
      displayName: input.displayName, bio: input.bio, city: input.city, gender: input.gender, seeking: input.seeking, minAge: input.minAge, maxAge: input.maxAge,
    });
  },
  async saveLooks(looks, lookPrefs) {
    await post('/api/gust', { looks, lookPrefs });
  },
  async saveQuiz(answers, tags) {
    await post('/api/quiz', { answers, tags });
  },
  async markHowItWorksSeen() {
    await post('/api/jak-to-dziala');
  },
  async saveTraining(swipes) {
    return post<{ confidence: number }>('/api/trening', { swipes });
  },
  async getTrainedIds() {
    return get<string[]>('/api/trening');
  },
  async completeOnboarding() {
    await post('/api/zakoncz');
  },
  async updateAgeRange(minAge, maxAge) {
    await post('/api/zakres-wieku', { minAge, maxAge });
  },

  async getVerification() {
    return (await get<{ status: VerificationStatus }>('/api/weryfikacja')).status;
  },
  async submitVerification(uri) {
    // Ponowne kodowanie do JPEG usuwa metadane EXIF.
    const img = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1080 } }], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });
    return (await post<{ status: VerificationStatus }>('/api/weryfikacja', await (await fetch(img.uri)).arrayBuffer())).status;
  },

  async getDiscover() {
    return (await get<Card[]>('/api/odkrywaj')).map(withHue);
  },
  async getPending() {
    return (await get<Card[]>('/api/oczekujace')).map(withHue);
  },
  async getCard(userId) {
    const c = await get<Card | null>(`/api/karta/${encodeURIComponent(userId)}`);
    return c ? withHue(c) : null;
  },
  async decide(userId, decision) {
    return post<{ matchId: string | null }>('/api/decyzja', { userId, decision });
  },
  async secondChance() {
    return get<Card | null>('/api/druga-szansa');
  },
  async answerSecondChance(userId, decision) {
    return post<{ matchId: string | null }>('/api/druga-szansa', { userId, decision });
  },
  async undoDecision(userId) {
    await post('/api/cofnij', { userId });
  },

  async listSparks() {
    return (await get<Spark[]>('/api/iskry')).map(withHue);
  },
  async listMessages(matchId) {
    return (await get<Message[]>(`/api/wiadomosci?match=${encodeURIComponent(matchId)}`)).map(withAudio);
  },
  async sendMessage(matchId, body) {
    await post('/api/wiadomosci', { matchId, body });
  },
  async markRead(matchId) {
    await post('/api/przeczytane', { matchId });
  },
  // Nowe wiadomości: zapytanie co 3 sekundy, tylko gdy rozmowa jest otwarta (jak czat na stronie fotograficznej).
  subscribeMessages(matchId, cb) {
    const q = `/api/wiadomosci?match=${encodeURIComponent(matchId)}`;
    let last: number | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      try {
        if (last === null) {
          // pierwsze zapytanie tylko ustala, od której wiadomości słuchamy (listę wczytuje listMessages)
          const rows = await get<Message[]>(q);
          last = rows.length ? Number(rows[rows.length - 1].id) : 0;
        } else {
          for (const m of await get<Message[]>(`${q}&po=${last}`)) {
            last = Math.max(last, Number(m.id));
            cb(withAudio(m));
          }
        }
      } catch {
        // chwilowy brak sieci – próbujemy dalej
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  },

  async react(matchId, messageId, emoji) {
    await post('/api/reakcja', { matchId, messageId, emoji });
  },
  async sendVoice(matchId, audio, ms) {
    await request('POST', `/api/wiadomosci/glos?match=${encodeURIComponent(matchId)}&ms=${Math.round(ms)}`, await audio.arrayBuffer(), { 'Content-Type': audio.type || 'audio/webm' });
  },
  async getPairQuestion(matchId) {
    return get<PairQuestionState>(`/api/pytanie-dnia?match=${encodeURIComponent(matchId)}`);
  },
  async answerPairQuestion(matchId, answer) {
    return post<PairQuestionState>('/api/pytanie-dnia', { matchId, answer });
  },
  async planDate(matchId, place, at) {
    return post<DatePlan | null>('/api/randka', { matchId, place, at });
  },
  async answerDate(id, answer) {
    await post('/api/randka/odpowiedz', answer === 'cancel' ? { id, cancel: true } : { id, ok: answer === 'ok' });
  },

  async report(userId, matchId, reason, details) {
    await post('/api/zglos', { userId, matchId, reason, details });
  },
  async block(userId) {
    await post('/api/blokuj', { userId });
  },
  async requestFoundEachOther(matchId, app) {
    await post('/api/znalezlismy', { matchId, action: 'propose', app });
  },
  async cancelFoundEachOther(matchId) {
    await post('/api/znalezlismy', { matchId, action: 'cancel' });
  },
  async confirmFoundEachOther(matchId) {
    await post('/api/znalezlismy', { matchId, action: 'confirm' });
  },

  async getConsents() {
    return get<Consent[]>('/api/zgody');
  },
  async withdrawConsent(kind) {
    await post('/api/zgody/wycofaj', { kind });
  },
  async setPushEnabled(t) {
    await post('/api/powiadomienia', { token: t, version: LEGAL_VERSION });
  },
  async webPush(subscription, endpoint) {
    await post('/api/powiadomienia/web', { subscription, endpoint });
  },
  async webPushTest() {
    return post<PushTestResult>('/api/powiadomienia/web', { test: true });
  },
  async deleteAccount() {
    await post('/api/konto/usun');
    await setToken(null);
  },

  async submitFeedback(f, media: FeedbackMedia[]) {
    const tt = (await secureStorage.getItem(TESTER_KEY).catch(() => null)) ?? '';
    const files = media.slice(0, 3);
    const r = await request<{ id: number; uploadToken: string }>('POST', '/api/zgloszenie', { ...f, files: files.length }, tt ? { 'X-Tester-Token': tt } : {});
    for (const m of files) {
      const path = `/api/zgloszenie/${r.id}/zdjecie?t=${encodeURIComponent(r.uploadToken)}`;
      if (m.video) {
        // nagranie wysyłamy tak, jak jest (MP4 / MOV / WebM, do 50 MB)
        const blob = await (await fetch(m.uri)).blob();
        await request('POST', path, await blob.arrayBuffer(), { 'Content-Type': blob.type || 'video/mp4' });
        continue;
      }
      // Ponowne kodowanie do JPEG usuwa metadane (m.in. lokalizację) i zmniejsza plik.
      const img = await ImageManipulator.manipulateAsync(m.uri, [{ resize: { width: 1280 } }], { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG });
      await post(path, await (await fetch(img.uri)).arrayBuffer());
    }
  },

  async signupTester(x) {
    const r = await post<{ token?: string }>('/api/testy', x);
    if (r.token) await secureStorage.setItem(TESTER_KEY, r.token);
  },
  async canReport() {
    if (await getToken()) return true;
    return !!(await this.testerChat().catch(() => null));
  },
  async testerChat(after = 0) {
    const t = await secureStorage.getItem(TESTER_KEY).catch(() => null);
    if (!t) return null;
    try {
      const chat = await request<TesterChat>('GET', `/api/tester/czat?po=${after}`, undefined, { 'X-Tester-Token': t });
      return { ...chat, messages: chat.messages.map(withChatPhoto) };
    } catch (e) {
      if (toNexoError(e).code === 'NEXO_TESTER_UNKNOWN') {
        await secureStorage.removeItem(TESTER_KEY).catch(() => undefined);
        return null;
      }
      throw e;
    }
  },
  async testerLogin(name, password) {
    const r = await post<{ token: string }>('/api/tester/wejdz', { name, password });
    await secureStorage.setItem(TESTER_KEY, r.token);
  },
  async testerFromAccount() {
    const r = await post<{ token: string }>('/api/tester/z-konta');
    await secureStorage.setItem(TESTER_KEY, r.token);
  },
  async testerSetPassword(password) {
    const tt = (await secureStorage.getItem(TESTER_KEY).catch(() => null)) ?? '';
    await request('POST', '/api/tester/haslo', { password }, { 'X-Tester-Token': tt });
  },
  async testerLogout() {
    await secureStorage.removeItem(TESTER_KEY).catch(() => undefined);
  },
  async pushKey() {
    return (await get<{ key: string }>('/api/push/klucz')).key;
  },
  async testerPush(subscription, endpoint) {
    const t = (await secureStorage.getItem(TESTER_KEY).catch(() => null)) ?? '';
    await request('POST', '/api/tester/push', { subscription, endpoint }, { 'X-Tester-Token': t });
  },
  async testerPushTest() {
    const t = (await secureStorage.getItem(TESTER_KEY).catch(() => null)) ?? '';
    return request<PushTestResult>('POST', '/api/tester/push', { test: true }, { 'X-Tester-Token': t });
  },
  async testerSend(text, photos = []) {
    const t = (await secureStorage.getItem(TESTER_KEY).catch(() => null)) ?? '';
    const keys: string[] = [];
    for (const uri of photos) keys.push((await request<{ key: string }>('POST', '/api/tester/czat/zdjecie', await chatJpeg(uri), { 'X-Tester-Token': t })).key);
    await request('POST', '/api/tester/czat', { body: text, photos: keys }, { 'X-Tester-Token': t });
  },
  async testerPrivate(after = 0) {
    const t = (await secureStorage.getItem(TESTER_KEY).catch(() => null)) ?? '';
    return (await request<{ messages: TesterChatMessage[] }>('GET', `/api/tester/prywatne?po=${after}`, undefined, { 'X-Tester-Token': t })).messages.map(withChatPhoto);
  },
  async testerPrivateSend(text, photos = []) {
    const t = (await secureStorage.getItem(TESTER_KEY).catch(() => null)) ?? '';
    const keys: string[] = [];
    for (const uri of photos) keys.push((await request<{ key: string }>('POST', '/api/tester/czat/zdjecie?prywatne=1', await chatJpeg(uri), { 'X-Tester-Token': t })).key);
    await request('POST', '/api/tester/prywatne', { body: text, photos: keys }, { 'X-Tester-Token': t });
  },
  async testerPrivateRead() {
    const t = (await secureStorage.getItem(TESTER_KEY).catch(() => null)) ?? '';
    await request('POST', '/api/tester/prywatne/przeczytane', {}, { 'X-Tester-Token': t });
  },
  async testerPrivateDelete(id) {
    const t = (await secureStorage.getItem(TESTER_KEY).catch(() => null)) ?? '';
    await request('POST', '/api/tester/prywatne/usun', { id }, { 'X-Tester-Token': t });
  },
  async testerDeleteMessage(id) {
    const t = (await secureStorage.getItem(TESTER_KEY).catch(() => null)) ?? '';
    await request('POST', '/api/tester/czat/usun', { id }, { 'X-Tester-Token': t });
  },

  admin: {
    async isModerator() {
      if (!(await adminKey())) return false;
      try {
        await admin('GET', 'sprawdz');
        return true;
      } catch {
        return false;
      }
    },
    async unlock(password) {
      await request('GET', '/api/panel/sprawdz', undefined, { 'X-Admin-Key': password });
      await secureStorage.setItem(ADMIN_KEY, password);
    },
    async lock() {
      await secureStorage.removeItem(ADMIN_KEY).catch(() => undefined);
    },
    async stats() {
      return admin<AdminStats>('GET', 'statystyki');
    },
    async setRegistrationOpen(open) {
      await admin('POST', 'rejestracja', { open });
    },
    async setSiteOffline(offline) {
      await admin('POST', 'strona', { offline });
      reportSiteOffline(offline);
    },
    async testerCode(renew) {
      return admin<TesterCodeInfo>(renew ? 'POST' : 'GET', 'kod-testow');
    },
    async groupChat(after = 0) {
      return (await admin<TesterChatMessage[]>('GET', `grupa?po=${after}`)).map(withChatPhoto);
    },
    async groupSend(text, photos = []) {
      const keys: string[] = [];
      for (const uri of photos) keys.push((await admin<{ key: string }>('POST', 'grupa/zdjecie', await chatJpeg(uri))).key);
      await admin('POST', 'grupa', { body: text, photos: keys });
    },
    async listProfiles() {
      return (await admin<AdminProfile[]>('GET', 'profile')).map((p) => ({ ...p, photoUrl: abs(p.photoUrl) }));
    },
    async push(subscription, endpoint) {
      await admin('POST', 'push', { subscription, endpoint });
    },
    async pushTest() {
      return admin<PushTestResult>('POST', 'push', { test: true });
    },
    async deleteGroupMessage(id) {
      await admin('POST', 'grupa/usun', { id });
    },
    async privateThreads() {
      return admin<PrivateThread[]>('GET', 'prywatne');
    },
    async privateChat(testerId, after = 0) {
      return (await admin<TesterChatMessage[]>('GET', `prywatne/rozmowa?tester=${testerId}&po=${after}`)).map(withChatPhoto);
    },
    async privateSend(testerId, text, photos = []) {
      const keys: string[] = [];
      for (const uri of photos) keys.push((await admin<{ key: string }>('POST', 'grupa/zdjecie', await chatJpeg(uri))).key);
      await admin('POST', `prywatne?tester=${testerId}`, { body: text, photos: keys });
    },
    async privateRead(testerId) {
      await admin('POST', 'prywatne/przeczytane', { testerId });
    },
    async privateDelete(id) {
      await admin('POST', 'prywatne/usun', { id });
    },
    async muteTester(id, muted) {
      await admin('POST', 'testerzy/wycisz', { id, muted });
    },
    async resetTesterPassword(id) {
      return (await admin<{ password: string }>('POST', 'testerzy/haslo', { id })).password;
    },
    async deleteAllAccounts(confirm) {
      return (await admin<{ deleted: number }>('POST', 'usun-wszystkie-konta', { confirm })).deleted;
    },
    async listModeration() {
      return admin<ModerationItem[]>('GET', 'moderacja');
    },
    async resolveModeration(id, decision, notes, flagReporter) {
      await admin('POST', 'moderacja', { id, decision, notes, flagReporter });
    },
    async listFeedback() {
      return (await admin<FeedbackItem[]>('GET', 'problemy')).map((f) => ({ ...f, photos: (f.photos ?? []).map((u) => abs(u) ?? u) }));
    },
    async setFeedbackStatus(id, status, notes) {
      await admin('POST', 'problemy', { id, status, notes });
    },
    async listTesters() {
      return admin<TesterSignup[]>('GET', 'testerzy');
    },
    async setTesterStatus(id, status, notes) {
      await admin('POST', 'testerzy', { id, status, notes });
    },
    async listVerifications() {
      return (await admin<VerificationItem[]>('GET', 'weryfikacje')).map((v) => ({ ...v, photoUrl: abs(v.photoUrl), selfieUrl: abs(v.selfieUrl) }));
    },
    async resolveVerification(userId, approve) {
      await admin('POST', 'weryfikacje', { userId, approve });
    },
    async listNewPhotos() {
      return (await admin<PhotoReviewItem[]>('GET', 'zdjecia-nowe')).map((p) => ({ ...p, url: abs(p.url), others: p.others.map((o) => abs(o) ?? o) }));
    },
    async resolveNewPhoto(key, action) {
      await admin('POST', 'zdjecia-nowe', { key, action });
    },
    async today() {
      return admin<AdminToday>('GET', 'dzis');
    },
    async launchChecklist() {
      return admin<LaunchChecklist>('GET', 'premiera');
    },
    async setPreviewProfile(on) {
      await admin('POST', 'przyklad', { on });
      setPreviewDisabled(!on);
    },
    async setGrace(on) {
      await admin('POST', 'karencja', { on });
    },
    async clearLocks() {
      await admin('POST', 'blokady/zdejmij');
    },
    async clientErrors() {
      return admin<ClientErrorGroup[]>('GET', 'bledy');
    },
    async clearClientErrors(group) {
      await admin('POST', 'bledy/wyczysc', group ?? {});
    },
    async funnel() {
      return admin<AdminFunnel>('GET', 'lejek');
    },
    async deleteTester(id) {
      await admin('POST', 'testerzy/usun', { id });
    },
  },
};
