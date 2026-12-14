/**
 * Tryb demo – cała aplikacja działa w pamięci, bez serwera. Służy do oglądania UI i testów ręcznych.
 * Jedyna osoba w Odkrywaj/Oczekujących to profil przykładowy „Szymon” (zdjęcia udostępnione za zgodą).
 * Logika (filtry, iskra, uczenie, zasady, moderacja) to ten sam kod co na serwerze.
 */
import {
  GENDERS,
  TRAINING_PROFILES,
  ageFromBirthdate,
  detectAbuse,
  learnPreferences,
  MAX_TAGS,
  cleanLooks,
  cleanLookPrefs,
  combinedConfidence,
  neutralModel,
  rankCandidates,
  seedFromString,
  shapeFromAnswers,
  toVector,
  trainingProfileById,
  type Gender,
  type LearningSignal,
  type MatchPerson,
  type PreferenceModel,
} from '../matching';
import { reportSiteOffline } from '../siteStatus';
import { NexoError } from './types';
import { normalizeTesterNick } from '../../../shared/testerNick.ts';
import { cleanIsland } from '../../../shared/island';
import { cleanPrompts } from '../../../shared/profilePrompts';
import { blobUrl, liveDate, localExtras, withReaction } from './local';
import type { TypeSnapshot, ClientErrorGroup, ClientErrorInput, VerificationStatus, Card, Consent, FeedbackItem, Me, Message, ModerationItem, NexoApi, Spark, TesterChatMessage, TesterSignup } from './types';
import { toNexoError } from './errors';
import { GOODBYE_LEN, GOODBYES } from '../../../shared/goodbye';
import { t } from '../../i18n';

const DEMO_TERMS = ['kurw', 'chuj', 'jeban', 'pierdol', 'spierdalaj', 'cwel', 'zabije cie', 'zgwalc', 'zdechnij'];

interface DemoPerson { person: MatchPerson; model: PreferenceModel; bio: string; city: string; hue: number; name: string; approvesBack: boolean }

/** Profile przykładowe pokazywane w demo – został tylko jeden. */
const SAMPLE_IDS = new Set(['t-m09']);
const isSample = (id: string) => SAMPLE_IDS.has(id.replace(/^demo-/, ''));
/** Stała iskra z profilem przykładowym. */
const SAMPLE_MATCH = 'match-demo-t-m09';
/** Pytanie dnia i „Idę na randkę” w demo (8.12.2026). */
const extras = localExtras('nexo-demo-extra-v1');

const PEOPLE: DemoPerson[] = TRAINING_PROFILES.filter((p) => SAMPLE_IDS.has(p.id)).map((p) => ({
  person: {
    // Szuka wszystkich – jedyny profil ma być widoczny dla każdego, kto szuka mężczyzn.
    id: `demo-${p.id}`, status: 'active', gender: p.gender, seeking: [...GENDERS],
    age: p.age, minAge: 18, maxAge: 35, answers: p.answers, tags: p.tags,
  },
  model: neutralModel(toVector(p.answers)),
  bio: p.bio,
  city: p.city,
  hue: p.hue,
  name: p.name,
  // Nowych iskier w demo nie ma: „Tak” dla profilu przykładowego pokazuje tylko animację „¡Es un match!”
  // i prowadzi do stałej rozmowy z nim (decide niżej).
  approvesBack: false,
}));

const byId = new Map(PEOPLE.map((p) => [p.person.id, p]));

const REPLIES = [
  'Cześć! Miło, że się udało 😊',
  'Też tak mam! Opowiesz coś więcej?',
  'Haha, dobre. Jak minął Ci dzień?',
  'Lubię nasze tempo. Bez pośpiechu.',
];

interface State {
  email: string | null;
  signedIn: boolean;
  me: Me;
  swipes: { profileId: string; liked: boolean }[];
  decisions: Map<string, 'approve' | 'reject'>;
  suggestions: Map<string, { kind: 'daily' | 'discover'; status: 'pending' | 'approved' | 'rejected'; card: Card }>;
  sparks: Map<string, Spark>;
  messages: Map<string, Message[]>;
  /** Ile wiadomości w rozmowie już przeczytano (brak = rozmowy jeszcze nie otwarto). */
  read: Map<string, number>;
  listeners: Map<string, Set<(m: Message) => void>>;
  consents: Consent[];
  blocked: Set<string>;
  feedback: FeedbackItem[];
  testers: TesterSignup[];
  moderation: ModerationItem[];
  authListeners: Set<() => void>;
}

function freshMe(): Me {
  return {
    id: 'demo-me', displayName: null, bio: null, city: null, photoUrl: null, status: 'onboarding', onboardingStep: 'age', birthdate: null,
    minAge: 18, maxAge: 35, gender: null, seeking: [], answers: null, tags: [], target: null, likedTags: [], confidence: 0, samples: 0, trainingCount: 0,
  };
}

const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

/** Przykładowe wpisy do panelu moderatora w demo (bez prawdziwych danych). */
function sampleFeedback(): FeedbackItem[] {
  return [
    { id: 3, kind: 'blad', message: 'Po zmianie zdjęcia profil dalej pokazuje stare. Pomaga dopiero wylogowanie.', contactEmail: 'ola.test@example.com', platform: 'ios', appVersion: '0.1.0', fromUser: true, status: 'nowe', notes: null, createdAt: ago(2) },
    { id: 2, kind: 'pomysl', message: 'Fajnie byłoby móc wybrać kilka miast naraz.', contactEmail: null, platform: 'android', appVersion: '0.1.0', fromUser: true, status: 'w_toku', notes: 'Na listę na po starcie.', createdAt: ago(26) },
    { id: 1, kind: 'konto', message: 'Nie dochodzi kod logowania na Onet.', contactEmail: 'kuba.test@example.com', platform: 'web', appVersion: '0.1.0', fromUser: false, status: 'zamkniete', notes: 'Trafiał do spamu.', createdAt: ago(70) },
  ];
}
function sampleTesters(): TesterSignup[] {
  return [
    { id: 4, name: 'Marta', platform: 'ios', device: 'iPhone 15', city: 'Kraków', motivation: 'Chcę pomóc, sama szukam kogoś na spokojnie.', status: 'aktywny', notes: null, createdAt: ago(1), joined: true, accountName: 'Marta', lastActive: ago(0.2), lastActiveApp: ago(0.2), hasPassword: true, chatMessages: 4, reports: 1 },
    { id: 3, name: 'Piotr', platform: 'android', device: 'Pixel 8', city: 'Gdańsk', motivation: null, status: 'nowy', notes: null, createdAt: ago(5), lastActive: ago(3), lastActiveTesty: ago(3), hasPassword: true, chatMessages: 0, reports: 0 },
    { id: 2, name: 'Zuza', platform: 'android', device: 'Samsung S23', city: 'Warszawa', motivation: 'Testuję aplikacje zawodowo.', status: 'zaproszony', notes: 'Link wysłany.', createdAt: ago(30) },
    { id: 1, name: 'Adam', platform: 'web', device: null, city: 'Poznań', motivation: null, status: 'aktywny', notes: null, createdAt: ago(80), joined: true, accountName: null },
  ];
}
/** Wspólny czat testerów w demo (tylko w pamięci). */
const group: TesterChatMessage[] = [
  { id: 1, from: 'admin', author: 'Nexo', body: 'Cześć wszystkim! Tu piszemy o testach – pytania, wrażenia, co nie działa.', accessCode: null, createdAt: ago(30) },
  { id: 2, from: 'tester', testerId: 2, author: 'Zuza', body: 'Hej! Kiedy dostaniemy kod?', accessCode: null, createdAt: ago(26) },
  { id: 3, from: 'admin', author: 'Nexo', body: '1 stycznia – kod pojawi się tutaj.', accessCode: null, createdAt: ago(25) },
];
let demoTester: string | null = null;
/** Rozmowy prywatne moderatora z testerami w demo (7.12.2026, tylko w pamięci): testerId → wiadomości. */
const priv = new Map<number, TesterChatMessage[]>([[4, [
  { id: 101, from: 'admin', testerId: 4, author: 'Nexo', body: 'Cześć Marta! Dzięki za zgłoszenie – możesz napisać, na jakim ekranie to było?', accessCode: null, createdAt: ago(2) },
  { id: 102, from: 'tester', testerId: 4, author: 'Marta', body: 'Jasne, w Czatach po powrocie z profilu.', accessCode: null, createdAt: ago(1.5) },
]]]);
const privRead = new Map<number, { tester: number; admin: number }>([[4, { tester: 101, admin: 101 }]]);
let privId = 200;
const demoTesterId = () => s.testers.find((t) => t.name === demoTester)?.id ?? -1;
const privFor = (id: number, viewer: 'admin' | 'tester') => (priv.get(id) ?? []).map((m) => ({ ...m, mine: m.from === viewer }));
function privPush(id: number, from: 'admin' | 'tester', body: string, photos: string[]) {
  const name = s.testers.find((t) => t.id === id)?.name ?? 'Tester';
  const m: TesterChatMessage = { id: ++privId, from, testerId: id, author: from === 'admin' ? 'Nexo' : name, body, photos, accessCode: null, createdAt: now() };
  priv.set(id, [...(priv.get(id) ?? []), m]);
  const r = privRead.get(id) ?? { tester: 0, admin: 0 };
  privRead.set(id, from === 'admin' ? { ...r, admin: m.id } : { ...r, tester: m.id });
}
const privUnread = (id: number, viewer: 'admin' | 'tester') =>
  (priv.get(id) ?? []).filter((m) => m.from !== viewer && m.id > (privRead.get(id)?.[viewer] ?? 0)).length;
const groupFor = (mine: 'admin' | string) => group.map((m) => ({ ...m, mine: mine === 'admin' ? m.from === 'admin' : m.from === 'tester' && m.author === mine }));

function sampleModeration(): ModerationItem[] {
  return [
    { id: 2, source: 'report', status: 'open', createdAt: ago(3), reviewedAt: null, notes: null, userId: 'demo-x1', userName: 'Konto testowe A', userStatus: 'suspended', reason: 'nekanie', details: 'Pisze mimo prośby, żeby przestał.', reporterName: 'Konto testowe B', matchedTerms: null, message: null },
    { id: 1, source: 'auto', status: 'open', createdAt: ago(9), reviewedAt: null, notes: null, userId: 'demo-x2', userName: 'Konto testowe C', userStatus: 'suspended', reason: null, details: null, reporterName: null, matchedTerms: ['spierdalaj'], message: 'sp1erdalaj stąd' },
  ];
}

/** Nieprzeczytane w demo – jak na serwerze: wiadomości drugiej osoby po przeczytanych, nowa nieotwarta para = 1. */
function demoUnread(matchId: string): number {
  const all = s.messages.get(matchId) ?? [];
  const read = s.read.get(matchId);
  const n = all.slice(read ?? 0).filter((m) => m.senderId !== s.me.id).length;
  return n > 0 || read !== undefined || all.length ? n : 1;
}

/** Cicha rozmowa w demo – jak na serwerze: 2 dni od ostatniej wiadomości drugiej osoby. */
function demoQuiet(matchId: string): 'waiting' | null {
  const last = (s.messages.get(matchId) ?? []).at(-1);
  return last && last.senderId !== s.me.id && Date.now() - Date.parse(last.createdAt) >= 2 * 864e5 ? 'waiting' : null;
}

/** Selfie w demo (tylko w pamięci – po przeładowaniu zostaje sam znaczek). */
/** Karencja w demo – tylko przełącznik w panelu (demo nie ma innych prawdziwych kont). */
let demoGrace = false;
/** Błędy zgłoszone w demo (tylko w pamięci karty) i „pisze…” profilu przykładowego do chwili odpowiedzi. */
const demoErrors: (ClientErrorInput & { at: string })[] = [];
const demoTyping = new Map<string, number>();
let demoVerification: { status: VerificationStatus; uri: string | null } = { status: 'none', uri: null };
/** Demo: czy przykładowe „nowe zdjęcie” w panelu już przejrzano. */
let demoPhotoReviewed = false;
let demoPreviewOn = true;

const s: State = {
  email: null, signedIn: false, me: freshMe(), swipes: [], decisions: new Map(), suggestions: new Map(), sparks: new Map(),
  messages: new Map(), read: new Map(), listeners: new Map(), consents: [], blocked: new Set(),
  feedback: sampleFeedback(), testers: sampleTesters(), moderation: sampleModeration(), authListeners: new Set(),
};

/**
 * Zapamiętywanie stanu demo w przeglądarce (localStorage), żeby wersja dodana do ekranu
 * początkowego nie zaczynała od zera przy każdym uruchomieniu. Dane nie opuszczają urządzenia.
 * Gdy magazyn jest niedostępny (tryb prywatny, aplikacja natywna), demo działa jak dotąd – w pamięci.
 */
const STORAGE_KEY = 'nexo-demo-v1';

function storage(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

function persist() {
  const st = storage();
  if (!st) return;
  try {
    st.setItem(STORAGE_KEY, JSON.stringify({
      email: s.email, signedIn: s.signedIn, me: s.me, swipes: s.swipes, consents: s.consents,
      decisions: [...s.decisions], suggestions: [...s.suggestions], sparks: [...s.sparks],
      messages: [...s.messages], read: [...s.read], blocked: [...s.blocked],
      feedback: s.feedback, testers: s.testers, moderation: s.moderation,
    }));
  } catch {
    // brak miejsca lub zablokowany magazyn – demo działa dalej w pamięci
  }
}

function restore() {
  const st = storage();
  if (!st) return;
  try {
    const raw = st.getItem(STORAGE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    Object.assign(s, {
      email: d.email ?? null, signedIn: !!d.signedIn, me: { ...freshMe(), ...d.me }, swipes: d.swipes ?? [], consents: d.consents ?? [],
      decisions: new Map(d.decisions ?? []), suggestions: new Map(d.suggestions ?? []), sparks: new Map(d.sparks ?? []),
      messages: new Map(d.messages ?? []), read: new Map(d.read ?? []), blocked: new Set(d.blocked ?? []),
      feedback: d.feedback ?? sampleFeedback(), testers: (d.testers ?? sampleTesters()).map(({ email: _e, ...t }: TesterSignup & { email?: string }) => ({ ...t, name: t.name ?? '(bez imienia)' })), moderation: d.moderation ?? sampleModeration(),
    });
    // Zapis sprzed usunięcia treningu: konto na kroku „training” kończy rejestrację.
    if (s.me.onboardingStep === 'training') s.me = { ...s.me, status: 'active', onboardingStep: 'done' };
    // W demo jest tylko jedna iskra – z profilem przykładowym. Pozostałe (z usuniętych profili) znikają,
    // a rozmowa z Szymonem zostaje między uruchomieniami.
    s.sparks = new Map([...s.sparks].filter(([id]) => id === SAMPLE_MATCH));
    s.messages = new Map([...s.messages].filter(([id]) => id === SAMPLE_MATCH));
    // Zapis sprzed rezygnacji z zasad rozmowy: rozmowa czekająca na zasady jest już otwarta.
    s.sparks = new Map([...s.sparks].map(([id, sp]) => [id, { matchId: sp.matchId, otherId: sp.otherId, name: sp.name, photoUrl: sp.photoUrl, hue: sp.hue, score: sp.score, foundRequestBy: sp.foundRequestBy, foundApp: sp.foundApp ?? null, foundConfirmed: !!sp.foundConfirmed, ended: sp.ended ?? null, status: sp.status === 'closed' ? 'closed' : 'active' }]));
    // Zostawiamy tylko propozycje osób, które nadal istnieją w demo; profil przykładowy – tylko w Odkrywaj.
    // Stare (zdecydowane albo z Oczekujących) wpisy profilu przykładowego blokowałyby go – usuwamy je.
    s.suggestions = new Map([...s.suggestions].filter(([id, x]) => byId.has(id) && !(isSample(id) && (x.kind === 'daily' || x.status !== 'pending'))));
  } catch {
    // uszkodzony zapis – zaczynamy od nowa
  }
}

restore();

/** Iskra z profilem przykładowym (Szymon) – zawsze w zakładce Czaty, chyba że został zablokowany. */
function ensureSampleSpark() {
  const p = PEOPLE.find((x) => isSample(x.person.id));
  const cur = s.sparks.get(SAMPLE_MATCH);
  if (!p || (cur && cur.status !== 'closed') || s.blocked.has(p.person.id)) return;
  // Zamknięta (np. „Znaleźliśmy się”) wraca przy następnym uruchomieniu jako nowa.
  s.messages.delete(SAMPLE_MATCH);
  s.sparks.set(SAMPLE_MATCH, {
    matchId: SAMPLE_MATCH, otherId: p.person.id, name: p.name, photoUrl: null, hue: p.hue,
    status: 'active', score: null, foundRequestBy: null,
  });
}
ensureSampleSpark();

const TYPES_KEY = 'nexo-demo-typ-miesiace';
/** „Twój typ się zmienia” w demo: pierwszy stan typu w miesiącu na urządzeniu; zwraca zapis z wcześniejszego miesiąca. */
function typeSnapshots(cur: TypeSnapshot): TypeSnapshot | null {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    const all: TypeSnapshot[] = JSON.parse(ls?.getItem(TYPES_KEY) ?? '[]');
    if (!all.some((x) => x.month === cur.month)) ls?.setItem(TYPES_KEY, JSON.stringify([...all, cur].slice(-12)));
    return all.filter((x) => x.month < cur.month).sort((a, b) => b.month.localeCompare(a.month))[0] ?? null;
  } catch {
    return null;
  }
}

const SECOND_KEY = 'nexo-demo-druga-szansa';
/** Odczyt (bez argumentu) albo zapis stanu drugiej szansy w demo. */
function demoSecond(v?: { at: number | null; id: string | null }): { at: number | null; id: string | null } {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    if (v) {
      ls?.setItem(SECOND_KEY, JSON.stringify(v));
      return v;
    }
    return JSON.parse(ls?.getItem(SECOND_KEY) ?? 'null') ?? { at: null, id: null };
  } catch {
    return v ?? { at: null, id: null };
  }
}

/** Ostatnia decyzja (do cofnięcia) – tylko w pamięci tej sesji. */
let lastDecided: { id: string; kind: 'daily' | 'discover'; card: Card } | null = null;

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const fail = (code: string) => { throw toNexoError(new Error(code)); };

/** Mapa podobieństwa w demo: Twoje odpowiedzi i odpowiedzi osoby. */
function demoShape(answers: number[]): Card['shape'] {
  const me = shapeFromAnswers(s.me.answers);
  const them = shapeFromAnswers(answers);
  return me && them ? { me, them } : undefined;
}
function mePerson(): MatchPerson {
  const m = s.me;
  return {
    id: m.id, status: m.status, gender: m.gender ?? 'inna', seeking: m.seeking, age: m.birthdate ? ageFromBirthdate(m.birthdate) : 0,
    minAge: m.minAge, maxAge: m.maxAge, answers: m.answers ?? Array(10).fill(2), tags: m.tags, looks: m.looks, lookPrefs: m.lookPrefs,
  };
}

function myModel(): PreferenceModel {
  const signals: LearningSignal[] = [];
  for (const sw of s.swipes) {
    const p = trainingProfileById(sw.profileId);
    if (p) signals.push({ vector: toVector(p.answers), tags: p.tags, liked: sw.liked });
  }
  for (const [id, d] of s.decisions) {
    const p = byId.get(id);
    if (p) signals.push({ vector: toVector(p.person.answers), tags: p.person.tags, liked: d === 'approve' });
  }
  return learnPreferences(toVector(mePerson().answers), signals);
}

const demoPhotos = (): string[] => s.me.photos ?? (s.me.photoUrl ? [s.me.photoUrl] : []);
function setDemoPhotos(list: string[]): string[] {
  // Nowe główne zdjęcie zdejmuje znaczek „Zweryfikowane”, tak jak na serwerze.
  const mainChanged = (list[0] ?? null) !== s.me.photoUrl;
  s.me = { ...s.me, photoUrl: list[0] ?? null, photos: list.length > 1 ? list : undefined, verified: mainChanged ? false : s.me.verified };
  persist();
  return list;
}

function ensureActive() {
  if (s.me.status !== 'active') fail('NEXO_ACCOUNT_NOT_ACTIVE');
}

function rank(kind: 'daily' | 'discover', limit: number, minScore = 0): Card[] {
  const sampleIds = PEOPLE.filter((p) => isSample(p.person.id)).map((p) => p.person.id);
  const others = PEOPLE.filter((p) => !isSample(p.person.id));
  const excluded = new Set<string>([...s.decisions.keys(), ...sampleIds, ...s.blocked, ...s.suggestions.keys()]);
  const ranked = rankCandidates(mePerson(), myModel(), others, { excluded, limit, minScore });
  // Profil przykładowy: tylko w Odkrywaj, zawsze do wyboru – niezależnie od tego, kogo szukasz i jaki
  // masz przedział wieku, i także po wcześniejszej decyzji. Pomijamy go tylko, gdy już czeka na wybór.
  if (kind === 'discover') {
    const open = new Set([...s.suggestions].filter(([, x]) => x.status === 'pending').map(([id]) => id));
    const anyone: MatchPerson = { ...mePerson(), seeking: [...GENDERS], minAge: 18, maxAge: 99 };
    const samples = PEOPLE.filter((p) => isSample(p.person.id) && !open.has(p.person.id) && !s.blocked.has(p.person.id));
    ranked.push(...rankCandidates(anyone, myModel(), samples, {}));
  }
  const cards = ranked.map((r) => {
    const p = byId.get(r.id)!;
    const card: Card = { id: r.id, name: p.name, age: p.person.age, bio: p.bio, city: p.city, photoUrl: null, hue: p.hue, score: r.score, breakdown: r.breakdown, sharedTags: r.sharedTags, looksMatched: r.looksMatched, shape: demoShape(p.person.answers) };
    s.suggestions.set(r.id, { kind, status: 'pending', card });
    return card;
  });
  return cards;
}

function pendingOf(kind: 'daily' | 'discover'): Card[] {
  return [...s.suggestions.values()].filter((x) => x.kind === kind && x.status === 'pending').map((x) => x.card).sort((a, b) => b.score - a.score);
}

function emit(matchId: string, m: Message) {
  s.messages.set(matchId, [...(s.messages.get(matchId) ?? []), m]);
  persist();
  s.listeners.get(matchId)?.forEach((cb) => cb(m));
}

function moderate(body: string) {
  if (detectAbuse(body, DEMO_TERMS).flagged) {
    s.me = { ...s.me, status: 'suspended' };
    throw new NexoError('NEXO_SUSPENDED', 'Wiadomość została zatrzymana, a konto zawieszone do czasu weryfikacji przez moderatora.');
  }
}

function demoCode(): string {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const part = () => Array.from({ length: 4 }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
  return `NEXO-${part()}-${part()}-${part()}`;
}

/** Podgląd wyłączonej strony w demo: pamiętany tylko w tej karcie przeglądarki (sessionStorage). */
const OFFLINE_KEY = 'nexo-demo-wylaczona';
function readDemoOffline(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(OFFLINE_KEY) === '1';
  } catch {
    return false;
  }
}
function writeDemoOffline(offline: boolean) {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(OFFLINE_KEY, offline ? '1' : '0');
  } catch {
    // bez pamięci przeglądarki podgląd działa do przeładowania
  }
  demoOffline = offline;
}
let demoOffline = readDemoOffline();

const rawDemoApi: NexoApi = {
  demo: true,

  // W demo kod konta jest zapamiętany tylko w tej przeglądarce (pole „email” w zapisie stanu – zgodność wstecz).
  // W demo rejestracja jest zawsze otwarta.
  async registrationOpen() {
    return true;
  },
  // W demo wyłączenie strony działa tylko w tej karcie przeglądarki (podgląd ekranu pożegnania).
  async siteOffline() {
    return demoOffline;
  },
  async createAccount() {
    await wait();
    const code = demoCode();
    s.me = freshMe();
    s.email = code;
    s.signedIn = true;
    s.authListeners.forEach((cb) => cb());
    return code;
  },
  // demo: bez kluczy dostępu (Ustawienia i logowanie ich nie pokazują)
  async signInWithPasskey() {
    throw new Error('NEXO_PASSKEY_UNSUPPORTED');
  },
  async passkeys() {
    return [];
  },
  async addPasskey() {
    throw new Error('NEXO_PASSKEY_UNSUPPORTED');
  },
  async removePasskey() {},
  async signInWithCode(code) {
    await wait();
    const norm = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^NEXO/, '');
    if (!s.email || norm(code) !== norm(s.email)) fail('NEXO_INVALID_CODE');
    s.signedIn = true;
    s.authListeners.forEach((cb) => cb());
  },
  async newAccountCode() {
    await wait();
    s.email = demoCode();
    return s.email;
  },
  async signOut() {
    s.signedIn = false;
    s.authListeners.forEach((cb) => cb());
  },
  async hasSession() {
    return s.signedIn;
  },
  onAuthChange(cb) {
    s.authListeners.add(cb);
    return () => s.authListeners.delete(cb);
  },

  async getMe() {
    await wait(50);
    if (!s.signedIn) return null;
    if (!s.me.answers) return { ...s.me };
    const model = myModel();
    const confidence = combinedConfidence(model.confidence, s.me.looks, s.me.lookPrefs);
    return { ...s.me, target: model.target, likedTags: model.likedTags, confidence, samples: model.samples, trainingCount: s.swipes.length,
      typePrev: typeSnapshots({ month: new Date().toISOString().slice(0, 7), target: model.target, likedTags: model.likedTags, confidence }) };
  },
  async submitAgeAndConsents({ birthdate, specialCategory, ageDeclaration }) {
    await wait();
    let age: number;
    try { age = ageFromBirthdate(birthdate); } catch { return fail('NEXO_INVALID_BIRTHDATE'); }
    if (age < 18) fail('NEXO_UNDERAGE');
    if (age > 35) fail('NEXO_TOO_OLD');
    if (!specialCategory || !ageDeclaration) fail('NEXO_CONSENT_REQUIRED');
    s.consents = (['terms', 'privacy', 'special_category', 'age_declaration'] as const).map((kind) => ({ kind, version: 'szkic-2026-11', grantedAt: now() }));
    s.me = { ...s.me, birthdate, onboardingStep: 'profile' };
  },
  async saveProfile(input) {
    await wait();
    if (input.seeking.length === 0) fail('NEXO_INVALID_SEEKING');
    s.me = {
      ...s.me, displayName: input.displayName, bio: input.bio, city: input.city || null, gender: input.gender, seeking: input.seeking,
      minAge: input.minAge, maxAge: input.maxAge, photoUrl: input.photoUri ?? s.me.photoUrl,
      photos: input.photoUri && s.me.photos ? [input.photoUri, ...s.me.photos.slice(1)] : s.me.photos,
      onboardingStep: s.me.onboardingStep === 'profile' ? 'quiz' : s.me.onboardingStep,
    };
    if (s.me.status === 'paused' && s.consents.some((c) => c.kind === 'special_category')) s.me = { ...s.me, status: 'active' };
  },
  // Zdjęcia profilu w demo: adresy z galerii telefonu w pamięci urządzenia (najwyżej 6, pierwsze = główne).
  async addPhoto(uri) {
    await wait(100);
    const list = demoPhotos();
    if (list.length >= 6) fail('NEXO_PROFILE_PHOTOS_FULL');
    return setDemoPhotos([...list, uri]);
  },
  async changePhoto(index, action) {
    await wait(100);
    const list = demoPhotos();
    if (!(index >= 0 && index < list.length)) fail('NEXO_INVALID_ACTION');
    return setDemoPhotos(action === 'remove' ? list.filter((_, j) => j !== index) : [list[index], ...list.filter((_, j) => j !== index)]);
  },
  async saveLooks(looks, lookPrefs) {
    await wait();
    s.me = { ...s.me, looks: cleanLooks(looks), lookPrefs: cleanLookPrefs(lookPrefs) };
  },
  async saveQuiz(answers, tags) {
    await wait();
    toVector(answers);
    s.me = { ...s.me, answers, quizOutdated: false, tags: tags.slice(0, MAX_TAGS), onboardingStep: s.me.onboardingStep === 'quiz' ? 'how' : s.me.onboardingStep };
  },
  // Bez treningu: po „Jak to działa” konto od razu się aktywuje.
  async markHowItWorksSeen() {
    if (s.me.onboardingStep === 'how' || s.me.onboardingStep === 'training') {
      s.me = { ...s.me, status: 'active', onboardingStep: 'done' };
      rank('daily', 5, 40); // pierwsze propozycje od razu po rejestracji
    }
  },
  async saveTraining(swipes) {
    await wait(400);
    const ids = new Set(swipes.map((x) => x.profileId));
    s.swipes = [...s.swipes.filter((x) => !ids.has(x.profileId)), ...swipes];
    return { confidence: myModel().confidence };
  },
  async getTrainedIds() {
    return s.swipes.map((x) => x.profileId);
  },
  async completeOnboarding() {
    s.me = { ...s.me, status: 'active', onboardingStep: 'done' };
    rank('daily', 5, 40); // pierwsze propozycje od razu po rejestracji
  },
  async updateAgeRange(minAge, maxAge) {
    if (minAge < 18 || maxAge > 35 || maxAge < minAge) fail('NEXO_INVALID_AGE_RANGE');
    s.me = { ...s.me, minAge, maxAge };
  },

  async getVerification() {
    await wait(50);
    return s.me.verified ? 'approved' : demoVerification.status;
  },
  async submitVerification(uri) {
    await wait();
    if (!s.me.photoUrl) fail('NEXO_PHOTO_REQUIRED');
    if (s.me.verified) return 'approved';
    demoVerification = { status: 'pending', uri };
    return 'pending';
  },

  async getDiscover() {
    await wait();
    ensureActive();
    if (s.me.onBreak) return [];
    const existing = pendingOf('discover');
    return existing.length >= 3 ? existing : [...existing, ...rank('discover', 10 - existing.length)];
  },
  async getPending() {
    await wait();
    ensureActive();
    // Na bieżąco: przy każdym otwarciu uzupełniamy Oczekujące do 5 osób.
    const missing = 5 - pendingOf('daily').length;
    if (missing > 0 && !s.me.onBreak) rank('daily', missing, 40);
    return pendingOf('daily');
  },
  async getCard(userId) {
    const known = s.suggestions.get(userId)?.card;
    if (known) return known;
    // Profil przykładowy (np. z czatu) – karta liczona na bieżąco, nawet gdy nie czeka w propozycjach.
    const p = byId.get(userId);
    if (!p || !isSample(userId)) return null;
    const [r] = rankCandidates({ ...mePerson(), seeking: [...GENDERS], minAge: 18, maxAge: 99 }, myModel(), [p], {});
    return r ? { id: r.id, name: p.name, age: p.person.age, bio: p.bio, city: p.city, photoUrl: null, hue: p.hue, score: r.score, breakdown: r.breakdown, sharedTags: r.sharedTags, looksMatched: r.looksMatched, shape: demoShape(p.person.answers) } : null;
  },
  async decide(userId, decision) {
    await wait();
    ensureActive();
    const sug = s.suggestions.get(userId);
    if (!sug) fail('NEXO_NOT_SUGGESTED');
    s.decisions.set(userId, decision);
    lastDecided = { id: userId, kind: sug!.kind, card: sug!.card };
    sug!.status = decision === 'approve' ? 'approved' : 'rejected';
    // Profil przykładowy wraca do propozycji – Nexo proponuje go dalej (decyzja zostaje w nauce typu).
    if (isSample(userId)) s.suggestions.delete(userId);
    // „Tak” dla profilu przykładowego = dopasowanie z animacją „¡Es un match!” (żeby dało się ją zobaczyć w demo);
    // rozmowa z nim już jest, więc nic nowego nie powstaje, a profil wraca do Odkrywaj.
    if (decision === 'approve' && isSample(userId) && s.sparks.has(SAMPLE_MATCH)) return { matchId: SAMPLE_MATCH };
    const p = byId.get(userId)!;
    if (decision === 'approve' && p.approvesBack) {
      const matchId = `match-${userId}`;
      s.sparks.set(matchId, {
        matchId, otherId: userId, name: p.name, photoUrl: null, hue: p.hue, status: 'active',
        score: sug!.card.score, foundRequestBy: null,
      });
      return { matchId };
    }
    return { matchId: null };
  },

  // Druga szansa w demo: bez czekania 3 dni, raz na 30 dni (stan w pamięci urządzenia).
  async secondChance() {
    const seen = demoSecond();
    if (seen.at && Date.now() - seen.at < 30 * 864e5) {
      const sug = seen.id ? s.suggestions.get(seen.id) : undefined;
      return seen.id && s.decisions.get(seen.id) === 'reject' && sug ? sug.card : null;
    }
    const best = [...s.suggestions.entries()]
      .filter(([id, x]) => s.decisions.get(id) === 'reject' && !isSample(id) && x.card.score >= 80)
      .sort((a, b) => b[1].card.score - a[1].card.score)[0];
    if (!best) return null;
    demoSecond({ at: Date.now(), id: best[0] });
    return best[1].card;
  },
  async answerSecondChance(userId, decision) {
    if (demoSecond().id !== userId || s.decisions.get(userId) !== 'reject') fail('NEXO_INVALID_ACTION');
    demoSecond({ ...demoSecond(), id: null });
    if (decision === 'reject') return { matchId: null };
    s.decisions.delete(userId);
    const sug = s.suggestions.get(userId);
    if (sug) sug.status = 'pending';
    return this.decide(userId, 'approve');
  },
  async undoDecision(userId) {
    await wait(100);
    if (!lastDecided || lastDecided.id !== userId) fail('NEXO_UNDO_NONE');
    if ([...s.sparks.values()].some((x) => x.otherId === userId && x.matchId !== SAMPLE_MATCH)) fail('NEXO_UNDO_MATCHED');
    s.decisions.delete(userId);
    s.suggestions.set(userId, { kind: lastDecided!.kind, status: 'pending', card: lastDecided!.card });
    lastDecided = null;
  },

  async listSparks() {
    await wait(100);
    const list = [...s.sparks.values()].filter((x) => x.status !== 'closed');
    // Profil przykładowy: procent liczony na bieżąco (7.12.2026 – procent przy każdej osobie w Czatach).
    return Promise.all(list.map(async (x) => ({ ...x, score: x.score ?? (await this.getCard(x.otherId))?.score ?? null, unread: demoUnread(x.matchId), quiet: demoQuiet(x.matchId), date: extras.date(x.matchId) })));
  },
  async chatState(matchId) {
    return { readUpTo: (s.messages.get(matchId) ?? []).at(-1)?.id ?? null, typing: Date.now() < (demoTyping.get(matchId) ?? 0) };
  },
  async setTyping() {},
  async liveStatus() {
    const open = [...s.sparks.values()].filter((x) => x.status === 'active' && !x.ended);
    const typing = open.find((x) => Date.now() < (demoTyping.get(x.matchId) ?? 0));
    const dated = open.find((x) => liveDate(extras.date(x.matchId)));
    const plan = dated ? extras.date(dated.matchId)! : null;
    return {
      typing: typing ? { matchId: typing.matchId, name: typing.name } : null,
      date: dated && plan ? { matchId: dated.matchId, name: dated.name, place: plan.place, at: plan.at, ask: plan.ask } : null,
      pending: pendingOf('daily').length,
    };
  },
  async markRead(matchId) {
    s.read.set(matchId, (s.messages.get(matchId) ?? []).length);
    persist();
  },
  async listMessages(matchId) {
    return s.messages.get(matchId) ?? [];
  },
  async sendMessage(matchId, body) {
    await wait(100);
    ensureActive();
    const sp = s.sparks.get(matchId);
    if (!sp) return fail('NEXO_NOT_MEMBER');
    if (sp.status !== 'active' || sp.ended) return fail('NEXO_CHAT_CLOSED');
    moderate(body);
    emit(matchId, { id: `${Date.now()}`, matchId, senderId: s.me.id, body, createdAt: now() });
    const n = (s.messages.get(matchId) ?? []).length;
    demoTyping.set(matchId, Date.now() + 3000);
    setTimeout(() => emit(matchId, { id: `${Date.now()}r`, matchId, senderId: sp.otherId, body: t(REPLIES[n % REPLIES.length]), createdAt: now() }), 3000);
  },
  async endChat(matchId, goodbye) {
    await wait(100);
    const sp = s.sparks.get(matchId);
    if (!sp) return fail('NEXO_NOT_MEMBER');
    if (sp.status !== 'active' || sp.ended) return fail('NEXO_CHAT_CLOSED');
    const text = goodbye.text?.trim() || GOODBYES[goodbye.preset ?? -1];
    if (!text || text.length > GOODBYE_LEN) return fail('NEXO_INVALID_MESSAGE');
    moderate(text);
    const at = now();
    s.sparks.set(matchId, { ...sp, ended: { byMe: true, at } });
    emit(matchId, { id: `${Date.now()}`, matchId, senderId: s.me.id, body: text, kind: 'goodbye', createdAt: at });
  },
  async hideChat(matchId) {
    const sp = s.sparks.get(matchId);
    if (sp?.ended) s.sparks.set(matchId, { ...sp, status: 'closed' });
    persist();
  },
  async react(matchId, messageId, emoji) {
    s.messages.set(matchId, withReaction(s.messages.get(matchId) ?? [], messageId, emoji));
    persist();
  },
  async sendVoice(matchId, audio, ms) {
    ensureActive();
    const sp = s.sparks.get(matchId);
    if (!sp) return fail('NEXO_NOT_MEMBER');
    if (sp.status !== 'active') return fail('NEXO_CHAT_CLOSED');
    emit(matchId, { id: `${Date.now()}`, matchId, senderId: s.me.id, body: '', kind: 'voice', audioUrl: await blobUrl(audio), audioMs: ms, createdAt: now() });
    setTimeout(() => emit(matchId, { id: `${Date.now()}r`, matchId, senderId: sp.otherId, body: t('Masz fajny głos 😊'), createdAt: now() }), 1400);
  },
  async getPairQuestion(matchId) {
    return extras.pair(matchId);
  },
  async answerPairQuestion(matchId, answer) {
    await wait(150);
    return extras.answerPair(matchId, answer);
  },
  async planDate(matchId, place, at) {
    await wait(150);
    return extras.planDate(matchId, place, at);
  },
  async answerDate(id) {
    extras.answerDate(id);
  },
  subscribeMessages(matchId, cb) {
    const set = s.listeners.get(matchId) ?? new Set();
    set.add(cb);
    s.listeners.set(matchId, set);
    return () => set.delete(cb);
  },

  async report(userId) {
    await wait();
    s.blocked.add(userId);
    for (const [id, sp] of s.sparks) if (sp.otherId === userId) s.sparks.set(id, { ...sp, status: 'closed' });
  },
  async block(userId) {
    s.blocked.add(userId);
    for (const [id, sp] of s.sparks) if (sp.otherId === userId) s.sparks.set(id, { ...sp, status: 'closed' });
  },
  async requestFoundEachOther(matchId, app) {
    const sp = s.sparks.get(matchId);
    if (sp) s.sparks.set(matchId, { ...sp, foundRequestBy: s.me.id, foundApp: app, foundConfirmed: false });
    // W demo druga osoba po chwili potwierdza – aby pokazać cały przebieg.
    setTimeout(() => {
      const cur = s.sparks.get(matchId);
      if (cur && cur.foundRequestBy === s.me.id) s.sparks.set(matchId, { ...cur, foundConfirmed: true });
      persist();
    }, 1500);
  },
  async cancelFoundEachOther(matchId) {
    const sp = s.sparks.get(matchId);
    if (sp) s.sparks.set(matchId, { ...sp, foundRequestBy: null, foundApp: null, foundConfirmed: false });
  },
  async confirmFoundEachOther(matchId) {
    const sp = s.sparks.get(matchId);
    if (sp && sp.foundRequestBy === sp.otherId) s.sparks.set(matchId, { ...sp, foundConfirmed: true });
  },

  async getConsents() {
    return s.consents;
  },
  async withdrawConsent(kind) {
    s.consents = s.consents.filter((c) => c.kind !== kind);
    if (kind === 'special_category') s.me = { ...s.me, gender: null, seeking: [], status: 'paused', onboardingStep: 'profile' };
    if (kind === 'terms' || kind === 'privacy') s.me = { ...s.me, status: 'paused' };
  },
  async setPushEnabled(token) {
    s.consents = s.consents.filter((c) => c.kind !== 'push');
    if (token) s.consents.push({ kind: 'push', version: 'szkic-2026-11', grantedAt: now() });
  },
  // demo: bez Web Push (Ustawienia pokazują zwykły przełącznik)
  async webPush() {},
  async webPushTest() {
    return { sent: 0, results: [] };
  },
  async saveProfilePrompts(prompts) {
    await wait(100);
    s.me = { ...s.me, prompts: cleanPrompts(prompts) };
  },
  async setBreak(on) {
    await wait(100);
    s.me = { ...s.me, onBreak: on };
  },
  async saveIsland(prefs) {
    const island = cleanIsland(prefs);
    s.me = { ...s.me, island };
    return island;
  },
  async exportMyData() {
    await wait(100);
    // W demo wszystko jest na tym urządzeniu – plik ma ten sam układ co na prawdziwej stronie (bez części pól).
    const mine = [...s.messages.entries()].map(([matchId, list]) => ({
      z: s.sparks.get(matchId)?.name ?? null,
      mojeWiadomosci: list.filter((m) => m.senderId === s.me.id).map((m) => ({ tresc: m.kind === 'voice' ? '(wiadomość głosowa)' : m.body, wyslano: m.createdAt })),
    }));
    return {
      opis: 'Twoje dane w Nexo (wersja demo – wszystko z tego urządzenia).', pobrano: now(),
      konto: { imie: s.me.displayName, opis: s.me.bio, miasto: s.me.city, dataUrodzenia: s.me.birthdate, plec: s.me.gender, kogoSzukasz: s.me.seeking,
        szukanyWiek: { od: s.me.minAge, do: s.me.maxAge }, pytaniaWProfilu: s.me.prompts ?? [], przerwa: !!s.me.onBreak },
      quiz: s.me.answers ? { odpowiedzi: s.me.answers, zainteresowania: s.me.tags } : null,
      gust: { ja: s.me.looks ?? {}, podobaMiSie: s.me.lookPrefs ?? {} },
      zgody: s.consents,
      decyzje: [...s.decisions.entries()].map(([id, d]) => ({ osoba: byId.get(id)?.name ?? id, decyzja: d === 'approve' ? 'tak' : 'nie' })),
      rozmowy: mine,
    };
  },
  async reportClientError(e) {
    demoErrors.unshift({ ...e, at: now() });
    demoErrors.splice(50);
  },
  async deleteAccount() {
    await wait();
    extras.reset();
    s.me = freshMe();
    s.swipes = [];
    s.decisions.clear();
    s.suggestions.clear();
    s.sparks.clear();
    s.messages.clear();
    s.consents = [];
    s.blocked.clear();
    ensureSampleSpark();
    s.signedIn = false;
    s.authListeners.forEach((cb) => cb());
  },

  async submitFeedback(f, media) {
    await wait();
    if (f.message.trim().length < 10) fail('NEXO_FEEDBACK_EMPTY');
    if (f.kind === 'blad' && !media.length) fail('NEXO_FEEDBACK_MEDIA');
    const id = Math.max(0, ...s.feedback.map((x) => x.id)) + 1;
    s.feedback.unshift({
      id, kind: f.kind, message: f.message.trim(), contactEmail: f.contactEmail.trim().toLowerCase() || null, platform: f.platform || null,
      appVersion: f.appVersion || null, fromUser: s.signedIn, status: 'nowe', notes: null, createdAt: now(), photos: media.slice(0, 3).map((m) => m.uri),
      testerName: demoTester,
    });
  },
  async canReport() {
    return true;
  },
  // W demo wspólny czat testerów działa tylko w pamięci tej karty.
  async testerChat() {
    return demoTester ? { name: demoTester, joined: s.signedIn, hasPassword: true, muted: !!s.testers.find((t) => t.name === demoTester)?.muted, messages: groupFor(demoTester),
      privateCount: (priv.get(demoTesterId()) ?? []).length, privateUnread: privUnread(demoTesterId(), 'tester') } : null;
  },
  async testerSend(body, photos = []) {
    if (s.testers.find((t) => t.name === demoTester)?.muted) fail('NEXO_TESTER_MUTED');
    group.push({ id: Math.max(0, ...group.map((m) => m.id)) + 1, from: 'tester', testerId: s.testers.find((t) => t.name === demoTester)?.id ?? null, author: demoTester ?? 'Tester', body, photos, accessCode: null, createdAt: now() });
  },
  async testerPrivate() {
    return privFor(demoTesterId(), 'tester');
  },
  async testerPrivateSend(body, photos = []) {
    privPush(demoTesterId(), 'tester', body, photos);
  },
  async testerPrivateRead() {
    const id = demoTesterId();
    privRead.set(id, { admin: privRead.get(id)?.admin ?? 0, tester: Math.max(0, ...(priv.get(id) ?? []).map((m) => m.id)) });
  },
  async testerPrivateDelete(id) {
    const list = priv.get(demoTesterId()) ?? [];
    if (!list.some((m) => m.id === id && m.from === 'tester')) fail('NEXO_NOT_FOUND');
    priv.set(demoTesterId(), list.filter((m) => m.id !== id));
  },
  async testerDeleteMessage(id) {
    const i = group.findIndex((m) => m.id === id && m.from === 'tester' && m.author === demoTester);
    if (i < 0) fail('NEXO_NOT_FOUND');
    group.splice(i, 1);
  },
  async testerLogin(name) {
    demoTester = name!;
  },
  async testerSetPassword() {},
  async testerFromAccount() {
    // demo: konto połączone z pierwszym zapisem z listy
    const first = s.testers[0];
    if (!first) fail('NEXO_TESTER_NO_LINK');
    demoTester = first!.name;
  },
  async testerLogout() {
    demoTester = null;
  },
  // demo: bez powiadomień na telefon (brak serwera, który by je wysłał)
  async pushKey() {
    return null;
  },
  async testerPush() {},
  async testerPushTest() {
    return { sent: 0, results: [] };
  },
  async signupTester(x) {
    await wait();
    if (!x.consent) fail('NEXO_CONSENT_REQUIRED');
    if (!x.name.trim()) fail('NEXO_NAME_REQUIRED');
    const name = normalizeTesterNick(x.name);
    if (!name) fail('NEXO_NICK_FORMAT');
    if (!x.device.trim()) fail('NEXO_DEVICE_REQUIRED');
    const id = Math.max(0, ...s.testers.map((t) => t.id)) + 1;
    s.testers.unshift({
      id, name: name!, platform: x.platform, device: x.device.trim() || null, city: x.city.trim() || null,
      motivation: x.motivation.trim() || null, status: 'nowy', notes: null, createdAt: now(),
    });
    demoTester = name!;
  },

  // W demo każda osoba może obejrzeć panel moderatora (z przykładowymi wpisami).
  admin: {
    async isModerator() {
      return true;
    },
    async unlock() {},
    async setRegistrationOpen() {},
    async setSiteOffline(offline) {
      writeDemoOffline(offline);
      reportSiteOffline(offline);
    },
    async testerCode() {
      return { code: 'DOST-DEMO-2027', total: 3, count: 2, accounts: [
        { id: 'demo-a', name: 'Marta', status: 'active', createdAt: ago(1), testerName: 'Marta' },
        { id: 'demo-b', name: null, status: 'onboarding', createdAt: ago(3), testerName: null },
      ] };
    },
    async groupChat() {
      return groupFor('admin');
    },
    async deleteGroupMessage(id) {
      const i = group.findIndex((m) => m.id === id);
      if (i >= 0) group.splice(i, 1);
    },
    async resetTesterPassword(id) {
      if (!s.testers.some((t) => t.id === id)) fail('NEXO_NOT_FOUND');
      return 'demo1234';
    },
    async muteTester(id, muted) {
      const item = s.testers.find((t) => t.id === id);
      if (!item) fail('NEXO_NOT_FOUND');
      item!.muted = muted;
      persist();
    },
    async privateThreads() {
      return [...priv.entries()].filter(([, l]) => l.length).map(([id, l]) => {
        const last = l[l.length - 1]!;
        return { testerId: id, name: s.testers.find((t) => t.id === id)?.name ?? 'Tester', total: l.length, unread: privUnread(id, 'admin'),
          last: { from: last.from, body: last.body || '📷 Zdjęcie', createdAt: last.createdAt } };
      }).sort((a, b) => b.last.createdAt.localeCompare(a.last.createdAt));
    },
    async privateChat(id) {
      return privFor(id, 'admin');
    },
    async privateSend(id, body, photos = []) {
      if (!s.testers.some((t) => t.id === id)) fail('NEXO_NOT_FOUND');
      privPush(id, 'admin', body, photos);
    },
    async privateRead(id) {
      privRead.set(id, { tester: privRead.get(id)?.tester ?? 0, admin: Math.max(0, ...(priv.get(id) ?? []).map((m) => m.id)) });
    },
    async privateDelete(id) {
      for (const [k, l] of priv) priv.set(k, l.filter((m) => m.id !== id));
    },
    async groupSend(body, photos = []) {
      group.push({ id: Math.max(0, ...group.map((m) => m.id)) + 1, from: 'admin', author: 'Nexo', body, photos, accessCode: null, createdAt: now() });
    },
    // demo: jedno konto – to na tym urządzeniu
    async listProfiles() {
      await wait(100);
      return [{
        id: s.me.id, name: s.me.displayName, bio: s.me.bio ?? null, city: s.me.city ?? null, age: 24, photoUrl: s.me.photoUrl, status: s.me.status,
        step: 'done', verified: !!s.me.verified, createdAt: ago(48), lastActive: now(), joinedVia: 'wspolny', testerName: s.testers[0]?.name ?? null, lang: 'pl',
        tags: [], yes: [...s.decisions.values()].filter((d) => d === 'approve').length, no: [...s.decisions.values()].filter((d) => d === 'reject').length, matches: s.sparks.size, messages: [...s.messages.values()].reduce((n, m) => n + m.length, 0), reported: 0,
      }];
    },
    async push() {},
    async pushTest() {
      return { sent: 0, results: [] };
    },
    async deleteAllAccounts() {
      return 0;
    },
    async lock() {},
    async stats() {
      return { konta: 1, aktywne: s.me.status === 'active' ? 1 : 0, iskry: s.sparks.size, wiadomosci: [...s.messages.values()].reduce((n, m) => n + m.length, 0), usuniete: 0 };
    },
    async listModeration() {
      await wait(150);
      return [...s.moderation].sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open') || b.createdAt.localeCompare(a.createdAt));
    },
    async resolveModeration(id, decision, notes) {
      await wait(150);
      const item = s.moderation.find((m) => m.id === id);
      if (!item || item.status !== 'open') fail('NEXO_QUEUE_ITEM_NOT_OPEN');
      Object.assign(item!, { status: decision, notes: notes.trim() || null, reviewedAt: now(), userStatus: decision === 'banned' ? 'banned' : 'active' });
      persist();
    },
    async listFeedback() {
      await wait(150);
      return [...s.feedback];
    },
    async setFeedbackStatus(id, status, notes) {
      const item = s.feedback.find((f) => f.id === id);
      if (!item) fail('NEXO_NOT_FOUND');
      Object.assign(item!, { status, notes: notes.trim() || null });
      persist();
    },
    async listTesters() {
      await wait(150);
      return s.testers.map((t) => ({ ...t, privateUnread: privUnread(t.id, 'admin') }));
    },
    async setTesterStatus(id, status, notes) {
      const item = s.testers.find((t) => t.id === id);
      if (!item) fail('NEXO_NOT_FOUND');
      Object.assign(item!, { status, notes: notes.trim() || null });
      persist();
    },
    async listVerifications() {
      await wait(100);
      return demoVerification.status === 'pending'
        ? [{ userId: s.me.id, name: s.me.displayName, createdAt: now(), photoUrl: s.me.photoUrl, selfieUrl: demoVerification.uri }]
        : [];
    },
    // demo: własne zdjęcie profilu jako przykład nowego zdjęcia (decyzja tylko chowa je z listy)
    async listNewPhotos() {
      await wait(100);
      return s.me.photoUrl && !demoPhotoReviewed
        ? [{ key: 'demo', userId: s.me.id, name: s.me.displayName, createdAt: now(), main: true, status: s.me.status, verified: !!s.me.verified, url: s.me.photoUrl, others: [] }]
        : [];
    },
    async resolveNewPhoto() {
      demoPhotoReviewed = true;
    },
    async resolveVerification(userId, approve) {
      if (demoVerification.status !== 'pending' || userId !== s.me.id) fail('NEXO_NOT_FOUND');
      demoVerification = { status: approve ? 'approved' : 'rejected', uri: null };
      s.me = { ...s.me, verified: approve };
    },
    async today() {
      await wait(100);
      const msgs = [...s.messages.values()].reduce((n, m) => n + m.length, 0);
      return {
        dzis: { osoby: s.signedIn ? 1 : 0, decyzje: s.decisions.size, dopasowania: s.sparks.size, wiadomosci: msgs, noweKonta: 0 },
        wczoraj: { osoby: 0, decyzje: 0, dopasowania: 0, wiadomosci: 0, noweKonta: 0 },
        wszystkieKonta: s.me.status === 'active' ? 1 : 0,
      };
    },
    async launchChecklist() {
      await wait(100);
      return {
        stronaWlaczona: !readDemoOffline(), rejestracjaOtwarta: true, karencja: demoGrace,
        zgloszoneOsoby: s.moderation.filter((m) => m.status === 'open').length,
        weryfikacje: demoVerification.status === 'pending' ? 1 : 0,
        noweZdjecia: s.me.photoUrl && !demoPhotoReviewed ? 1 : 0,
        przyklad: demoPreviewOn,
        noweBledy: s.feedback.filter((f) => f.status === 'nowe').length,
      };
    },
    // demo: Szymon jest w danych przykładowych – przełącznik tylko pokazuje stan
    async setPreviewProfile(on) {
      demoPreviewOn = on;
    },
    async setGrace(on) {
      demoGrace = on;
    },
    async clearLocks() {
      await wait(100);
    },
    async clientErrors() {
      await wait(100);
      const groups = new Map<string, ClientErrorGroup>();
      // Przykład, żeby w demo było widać, jak wygląda lista.
      const list = demoErrors.length ? demoErrors : [{ kind: 'js' as const, message: "TypeError: Cannot read properties of undefined (reading 'photoUrl')", screen: '/discover', device: 'iPhone · Safari 18', version: 'demo', at: ago(2) }];
      for (const e of list) {
        const k = `${e.message}|${e.screen}`;
        const g = groups.get(k);
        if (g) { g.count += 1; g.first = e.at; } else groups.set(k, { kind: e.kind, message: e.message, screen: e.screen, count: 1, people: 1, first: e.at, last: e.at, device: e.device, version: e.version });
      }
      return [...groups.values()];
    },
    async clearClientErrors(group) {
      if (!group) demoErrors.splice(0);
      else for (let i = demoErrors.length - 1; i >= 0; i--) if (demoErrors[i].message === group.message && demoErrors[i].screen === (group.screen ?? '')) demoErrors.splice(i, 1);
    },
    async funnel() {
      await wait(100);
      const on = s.signedIn ? 1 : 0;
      const step = (ok: boolean) => (ok ? on : 0);
      return {
        steps: [
          { key: 'konto', label: 'Założone konto', n: on },
          { key: 'wiek', label: 'Wiek i zgody', n: step(!!s.me.birthdate) },
          { key: 'profil', label: 'Profil (imię, płeć, kogo szuka)', n: step(!!s.me.gender) },
          { key: 'quiz', label: 'Quiz', n: step(!!s.me.answers) },
          { key: 'aktywne', label: 'Koniec rejestracji', n: step(s.me.onboardingStep === 'done') },
          { key: 'decyzja', label: 'Pierwsza decyzja (tak/nie)', n: step(s.decisions.size > 0) },
          { key: 'dopasowanie', label: 'Pierwsze dopasowanie', n: step(s.sparks.size > 0) },
          { key: 'wiadomosc', label: 'Pierwsza wiadomość', n: step([...s.messages.values()].some((l) => l.some((m) => m.senderId === s.me.id))) },
        ],
        aktywni7: on, przerwa: s.me.onBreak ? 1 : 0,
      };
    },
    async deleteTester(id) {
      s.testers = s.testers.filter((t) => t.id !== id);
      persist();
    },
  },
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Każda operacja demo zapisuje stan po zakończeniu. */
export const demoApi: NexoApi = Object.fromEntries(
  Object.entries(rawDemoApi).map(([key, value]) => [
    key,
    typeof value === 'function'
      ? (...args: unknown[]) => {
          const result = value.apply(rawDemoApi, args);
          if (result instanceof Promise) return result.finally(persist);
          persist();
          return result;
        }
      : value,
  ]),
) as unknown as NexoApi;
