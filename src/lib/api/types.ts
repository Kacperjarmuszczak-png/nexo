import type { DisplayDimension, Gender, ProfileStatus } from '../matching';

/** „Znaleźliśmy się”: aplikacja, na którą para przechodzi. */
export type FoundApp = 'instagram' | 'messenger' | 'inna';

export type OnboardingStep = 'age' | 'profile' | 'quiz' | 'how' | 'training' | 'done';

export interface Me {
  id: string;
  email?: string;
  displayName: string | null;
  bio: string | null;
  city: string | null;
  photoUrl: string | null;
  status: ProfileStatus;
  onboardingStep: OnboardingStep;
  birthdate: string | null;
  minAge: number;
  maxAge: number;
  gender: Gender | null;
  seeking: Gender[];
  answers: number[] | null;
  tags: string[];
  /** Wyuczony wektor „kogo szukam” (null przed treningiem). */
  target: number[] | null;
  likedTags: string[];
  /** 0..1 – postęp poznawania typu. */
  confidence: number;
  samples: number;
  /** Liczba przesunięć na profilach przykładowych. */
  trainingCount: number;
  /** Gust: własne cechy wyglądu i stylu życia oraz co się podoba (opcjonalnie). */
  looks?: Record<string, string>;
  lookPrefs?: Record<string, string[]>;
}

export interface Card {
  id: string;
  name: string;
  age: number;
  bio: string | null;
  city: string | null;
  photoUrl: string | null;
  /** Do rysowania portretu zastępczego, gdy brak zdjęcia. */
  hue: number;
  score: number;
  breakdown: Record<DisplayDimension, number>;
  sharedTags: string[];
  /** Cechy tej osoby pasujące do Twojego gustu (np. „Oczy”, „Zarost”). */
  looksMatched?: string[];
}

export interface Spark {
  matchId: string;
  otherId: string;
  name: string;
  photoUrl: string | null;
  hue: number;
  /** Para od razu może pisać (bez ustalania zasad rozmowy). */
  status: 'active' | 'closed';
  score: number | null;
  /** Kto zaproponował „Znaleźliśmy się” – przejście na inną aplikację (null = nikt). */
  foundRequestBy: string | null;
  /** Na którą aplikację para chce przejść. */
  foundApp?: FoundApp | null;
  /** Druga osoba potwierdziła przejście. */
  foundConfirmed?: boolean;
}

export interface Message {
  id: string;
  matchId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface Consent {
  kind: 'terms' | 'privacy' | 'special_category' | 'age_declaration' | 'push';
  version: string;
  grantedAt: string;
}

export type ReportReason = 'obrazliwe_tresci' | 'nekanie' | 'grozby' | 'tresci_seksualne_bez_zgody' | 'falszywy_profil' | 'osoba_niepelnoletnia' | 'inne';

export interface ProfileInput {
  displayName: string;
  bio: string;
  city: string;
  gender: Gender;
  seeking: Gender[];
  minAge: number;
  maxAge: number;
  photoUri?: string | null;
}

export type FeedbackKind = 'blad' | 'pomysl' | 'pytanie' | 'konto' | 'inne';
export type FeedbackStatus = 'nowe' | 'w_toku' | 'zamkniete';
export type TesterPlatform = 'ios' | 'android' | 'web';
export type TesterStatus = 'nowy' | 'zaproszony' | 'aktywny' | 'odrzucony';

export interface FeedbackInput { kind: FeedbackKind; message: string; contactEmail: string; platform: string; appVersion: string }
export interface TesterInput { name: string; password: string; platform: TesterPlatform; device: string; city: string; motivation: string; consent: boolean }

export interface FeedbackItem {
  id: number; kind: FeedbackKind; message: string; contactEmail: string | null; platform: string | null; appVersion: string | null;
  /** Czy zgłoszenie wysłała zalogowana osoba. */
  fromUser: boolean;
  status: FeedbackStatus; notes: string | null; createdAt: string;
  /** Zrzuty ekranu (adresy do podglądu). */
  photos?: string[];
  /** Imię testera, jeśli zgłosiła osoba z zapisów. */
  testerName?: string | null;
}

export interface TesterSignup {
  id: number; name: string; platform: TesterPlatform; device: string | null; city: string | null; motivation: string | null;
  status: TesterStatus; notes: string | null; createdAt: string;
  /** Dostał(a) kod dostępu / założył(a) nim konto. */
  hasCode?: boolean;
  joined?: boolean;
  /** Nowe wiadomości od tej osoby na czacie / czy ma czat (zapis po 29.11.2026). */
  unread?: number;
  hasChat?: boolean;
}

/** Wiadomość na czacie z testerem. accessCode – wiadomość z kodem dostępu (karta „Załóż konto”). */
export interface TesterChatMessage { id: number; from: 'tester' | 'admin'; body: string; accessCode: string | null; createdAt: string }
export interface TesterChat { name: string; joined: boolean; hasPassword?: boolean; messages: TesterChatMessage[] }

export interface ModerationItem {
  id: number; source: 'report' | 'auto'; status: 'open' | 'cleared' | 'banned'; createdAt: string; reviewedAt: string | null; notes: string | null;
  userId: string; userName: string | null; userStatus: string | null;
  reason: ReportReason | null; details: string | null; reporterName: string | null;
  matchedTerms: string[] | null; message: string | null;
}

/** Kod dostępu na liście w panelu: tylko ostatnie 4 znaki. */
export interface AccessCode { id: number; hint: string; note: string | null; createdAt: string; usedAt: string | null; revoked: boolean }

export interface AdminStats { konta: number; aktywne: number; iskry: number; wiadomosci: number; usuniete: number }

/** Panel moderatora (tylko dla osób z tabeli moderators). */
export interface AdminApi {
  /** Czy na tym urządzeniu panel jest odblokowany (zapamiętane poprawne hasło). */
  isModerator(): Promise<boolean>;
  /** Odblokowanie panelu hasłem (ADMIN_KEY). */
  unlock(password: string): Promise<void>;
  /** Zapomnienie hasła panelu na tym urządzeniu. */
  lock(): Promise<void>;
  stats(): Promise<AdminStats | null>;
  /** Usuwa wszystkie konta (profile, zdjęcia, iskry, wiadomości). Zapisy testerów i zgłoszenia zostają. */
  deleteAllAccounts(confirm: string): Promise<number>;
  /** Otwiera / zamyka zakładanie kont. */
  setRegistrationOpen(open: boolean): Promise<void>;
  /** Wyłącza / włącza stronę dla użytkowników (panel działa zawsze). */
  setSiteOffline(offline: boolean): Promise<void>;
  /** Nowy jednorazowy kod dostępu (pełny kod tylko teraz). */
  createAccessCode(note?: string, testerId?: number): Promise<string>;
  listAccessCodes(): Promise<AccessCode[]>;
  revokeAccessCode(id: number): Promise<void>;
  /** Czat z osobą z zapisów; withCode – dołącz nowy kod dostępu. */
  testerChat(testerId: number, after?: number): Promise<TesterChatMessage[]>;
  testerSend(testerId: number, body: string, withCode?: boolean): Promise<void>;
  listModeration(): Promise<ModerationItem[]>;
  resolveModeration(id: number, decision: 'cleared' | 'banned', notes: string, flagReporter: boolean): Promise<void>;
  listFeedback(): Promise<FeedbackItem[]>;
  setFeedbackStatus(id: number, status: FeedbackStatus, notes: string): Promise<void>;
  listTesters(): Promise<TesterSignup[]>;
  setTesterStatus(id: number, status: TesterStatus, notes: string): Promise<void>;
}

/** Błąd z kodem z bazy (NEXO_*) przetłumaczonym na polski komunikat. */
export class NexoError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export interface NexoApi {
  readonly demo: boolean;
  /** Czy można zakładać konta (w czasie zamkniętych testów: nie). */
  registrationOpen(): Promise<boolean>;
  /** Czy programista wyłączył stronę (wtedy działa tylko panel). */
  siteOffline(): Promise<boolean>;
  /** Nowe konto: zwraca osobisty kod (pokazywany tylko raz) i od razu loguje. Przy zamkniętej rejestracji wymaga kodu dostępu. */
  createAccount(access?: string): Promise<string>;
  /** Logowanie osobistym kodem konta (NEXO-XXXX-XXXX-XXXX). */
  signInWithCode(code: string): Promise<void>;
  /** Nowy kod konta – stary przestaje działać, inne urządzenia są wylogowane. */
  newAccountCode(): Promise<string>;
  signOut(): Promise<void>;
  hasSession(): Promise<boolean>;
  onAuthChange(cb: () => void): () => void;

  getMe(): Promise<Me | null>;
  submitAgeAndConsents(input: { birthdate: string; specialCategory: boolean; ageDeclaration: boolean }): Promise<void>;
  saveProfile(input: ProfileInput): Promise<void>;
  saveQuiz(answers: number[], tags: string[]): Promise<void>;
  /** Gust: wygląd i styl życia (wszystko opcjonalne). */
  saveLooks(looks: Record<string, string>, lookPrefs: Record<string, string[]>): Promise<void>;
  markHowItWorksSeen(): Promise<void>;
  /** Zapisuje przesunięcia (także kolejne rundy treningu po rejestracji) i przelicza model. */
  saveTraining(swipes: { profileId: string; liked: boolean }[]): Promise<{ confidence: number }>;
  /** Id profili przykładowych, które już oceniono. */
  getTrainedIds(): Promise<string[]>;
  completeOnboarding(): Promise<void>;
  updateAgeRange(minAge: number, maxAge: number): Promise<void>;

  getDiscover(): Promise<Card[]>;
  getPending(): Promise<Card[]>;
  getCard(userId: string): Promise<Card | null>;
  decide(userId: string, decision: 'approve' | 'reject'): Promise<{ matchId: string | null }>;
  /** Cofa ostatnią decyzję (tylko najnowszą i tylko bez iskry) – osoba wraca do propozycji. */
  undoDecision(userId: string): Promise<void>;

  listSparks(): Promise<Spark[]>;
  listMessages(matchId: string): Promise<Message[]>;
  sendMessage(matchId: string, body: string): Promise<void>;
  subscribeMessages(matchId: string, cb: (m: Message) => void): () => void;

  report(userId: string, matchId: string | null, reason: ReportReason, details: string): Promise<void>;
  block(userId: string): Promise<void>;
  /** „Znaleźliśmy się”: propozycja przejścia na inną aplikację; druga osoba potwierdza. Konta zostają. */
  requestFoundEachOther(matchId: string, app: FoundApp): Promise<void>;
  cancelFoundEachOther(matchId: string): Promise<void>;
  confirmFoundEachOther(matchId: string): Promise<void>;

  getConsents(): Promise<Consent[]>;
  withdrawConsent(kind: Consent['kind']): Promise<void>;
  setPushEnabled(token: string | null): Promise<void>;
  deleteAccount(): Promise<void>;

  /** Czy na tym urządzeniu można zgłaszać problemy (zalogowane konto albo zapis do testów). */
  canReport(): Promise<boolean>;
  /** Zgłoszenie problemu / pomysłu – tylko testerzy (zapis do testów albo konto). */
  /** photoUris: do 3 zrzutów ekranu z urządzenia (zmniejszane, bez metadanych). */
  submitFeedback(input: FeedbackInput, photoUris?: string[]): Promise<void>;
  /** Zapis do naboru testerów – bez logowania. Zapamiętuje na urządzeniu przepustkę do czatu. */
  signupTester(input: TesterInput): Promise<void>;
  /** Czat zapisanej osoby z Tobą (null = na tym urządzeniu nikt się nie zapisał). */
  testerChat(after?: number): Promise<TesterChat | null>;
  testerSend(body: string): Promise<void>;
  /** Wejście do czatu imieniem i hasłem (inne urządzenie). */
  testerLogin(name: string, password: string): Promise<void>;
  testerSetPassword(password: string): Promise<void>;
  /** Zapomnij zapis na tym urządzeniu. */
  testerLogout(): Promise<void>;
  admin: AdminApi;
}
