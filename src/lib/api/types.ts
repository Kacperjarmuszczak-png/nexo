import type { DisplayDimension, Gender, ProfileStatus } from '../matching';
import type { ProfilePrompt } from '../../../shared/profilePrompts';
import type { IslandPrefs } from '../../../shared/island';
export type { IslandPrefs } from '../../../shared/island';
export type { ProfilePrompt } from '../../../shared/profilePrompts';

/** „Znaleźliśmy się”: aplikacja, na którą para przechodzi. */
export type FoundApp = 'instagram' | 'messenger' | 'inna';

export type OnboardingStep = 'age' | 'profile' | 'quiz' | 'how' | 'training' | 'done';

export interface TypeSnapshot { month: string; target: number[]; likedTags: string[]; confidence: number }
export interface Me {
  id: string;
  /** „Twój typ się zmienia”: ostatni zapis typu z wcześniejszego miesiąca. */
  typePrev?: TypeSnapshot | null;
  email?: string;
  displayName: string | null;
  bio: string | null;
  city: string | null;
  photoUrl: string | null;
  /** Wszystkie zdjęcia profilu (pierwsze = główne), gdy jest ich więcej niż jedno (11.12.2026). */
  photos?: string[];
  status: ProfileStatus;
  onboardingStep: OnboardingStep;
  birthdate: string | null;
  minAge: number;
  maxAge: number;
  gender: Gender | null;
  seeking: Gender[];
  answers: number[] | null;
  /** Odpowiedzi na wcześniejszą wersję pytań (przed 4.12.2026) – trzeba przejść quiz jeszcze raz. */
  quizOutdated?: boolean;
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
  /** Selfie zatwierdzone przez moderatora – znaczek „Zweryfikowane zdjęcie”. */
  verified?: boolean;
  /** Pytania w profilu – do 3 krótkich odpowiedzi na karcie (10.12.2026). */
  prompts?: ProfilePrompt[];
  /** Tryb przerwy: nie ma Cię w propozycjach innych i nie dostajesz nowych; rozmowy zostają (10.12.2026). */
  onBreak?: boolean;
  /** Własna wyspa (13.12.2026): kafelki i zamknięta pigułka. */
  island?: IslandPrefs;
  /** Ile kluczy dostępu (passkey) ma konto – przypomnienie „Zabezpiecz konto” (12.12.2026). */
  passkeys?: number;
  createdAt?: string;
}

/** Klucz dostępu konta (Face ID / odcisk palca) – lista w Ustawieniach. */
export interface PasskeyInfo { id: string; device: string | null; createdAt: string; lastUsedAt: string | null }

/** Stan rozmowy (10.12.2026): do której wiadomości druga osoba przeczytała i czy właśnie pisze. */
/** Wyspa na żywo: ktoś pisze, najbliższa randka (ask = już po, pora zapytać „Jak poszło?”), ile osób w Oczekujących. */
export interface LiveStatus {
  typing: { matchId: string; name: string } | null;
  date: { matchId: string; name: string; place: string; at: string; ask: boolean } | null;
  pending: number;
}
export interface ChatState { readUpTo: string | null; typing: boolean }

/** Błąd zauważony na telefonie (wysyłany do panelu). */
export interface ClientErrorInput { kind: 'js' | 'promise' | 'api' | 'render'; message: string; screen: string; device: string; version: string }
/** Błędy w panelu – pogrupowane po treści i ekranie. */
export interface ClientErrorGroup { kind: string; message: string; screen: string | null; count: number; people: number; first: string; last: string; device: string | null; version: string | null }
/** Lejek w panelu: ile kont doszło do każdego kroku. */
export interface AdminFunnel { steps: { key: string; label: string; n: number }[]; aktywni7: number; przerwa: number }

/** Weryfikacja selfie: brak, czeka na moderatora, zatwierdzona, odrzucona. */
export type VerificationStatus = 'none' | 'pending' | 'approved' | 'rejected';
/** Selfie czekające na moderatora (panel) – obok zdjęcie profilu do porównania. */
export interface VerificationItem { userId: string; name: string | null; createdAt: string; photoUrl: string | null; selfieUrl: string | null }

export interface Card {
  id: string;
  name: string;
  age: number;
  bio: string | null;
  city: string | null;
  photoUrl: string | null;
  /** Galeria (pierwsze = główne), gdy zdjęć jest więcej niż jedno. */
  photos?: string[];
  /** Do rysowania portretu zastępczego, gdy brak zdjęcia. */
  hue: number;
  score: number;
  breakdown: Record<DisplayDimension, number>;
  sharedTags: string[];
  /** Cechy tej osoby pasujące do Twojego gustu (np. „Oczy”, „Zarost”). */
  looksMatched?: string[];
  /** Zdjęcie potwierdzone selfie. */
  verified?: boolean;
  /** Pytania w profilu tej osoby. */
  prompts?: ProfilePrompt[];
  /** Mapa podobieństwa: Ty i ta osoba na 6 wymiarach quizu (0–1, co 0,25; kolejność `SHAPE_DIMENSIONS`). */
  shape?: { me: number[]; them: number[] };
  /** „Nie znika bez słowa”: odpowiada albo kończy rozmowy z szacunkiem. */
  respectful?: boolean;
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
  /** Nieprzeczytane wiadomości od drugiej osoby (nowa, jeszcze nieotwarta para = 1). */
  unread?: number;
  /** Druga osoba ma zweryfikowane zdjęcie (znaczek przy imieniu). */
  verified?: boolean;
  /** Cicha rozmowa (2 dni bez wiadomości): 'waiting' – druga osoba czeka na Twoją odpowiedź, 'silent' – nikt jeszcze nie napisał. */
  quiet?: 'waiting' | 'silent' | null;
  /** „Idę na randkę” – Twój plan spotkania (widzisz go tylko Ty). */
  date?: DatePlan | null;
  /** „Zakończ z szacunkiem”: kto zakończył (ja czy druga osoba) i kiedy; potem nie da się pisać. */
  ended?: { byMe: boolean; at: string } | null;
}

/** Plan spotkania z „Idę na randkę”. ask = minęły 3 godziny od spotkania, czas zapytać „Wszystko OK?”. */
export interface DatePlan { id: string; place: string; at: string; ask: boolean }

/** Ostrzeżenie pod wiadomością: numer konta/karty, prośba o pieniądze, link (widzi tylko odbiorca). */
export type ScamWarning = 'account' | 'money' | 'link';

export interface Reaction { emoji: string; count: number; mine: boolean }

export interface Message {
  id: string;
  matchId: string;
  senderId: string;
  body: string;
  createdAt: string;
  /** 'voice' – wiadomość głosowa (audioUrl, audioMs). */
  kind?: 'text' | 'voice' | 'goodbye';
  audioUrl?: string | null;
  audioMs?: number;
  warn?: ScamWarning | null;
  reactions?: Reaction[];
}

/** Pytanie dnia dla pary: index w PAIR_QUESTIONS; odpowiedź drugiej osoby widać po własnej. */
export interface PairQuestionState { day: string; index: number; mine: number | null; theirs: number | null; theyAnswered: boolean }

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
/** Plik do zgłoszenia: zdjęcie / zrzut ekranu albo nagranie ekranu. */
export interface FeedbackMedia { uri: string; video: boolean }
export interface TesterInput { name: string; password: string; platform: TesterPlatform; device: string; city: string; motivation: string; consent: boolean }

export interface FeedbackItem {
  id: number; kind: FeedbackKind; message: string; contactEmail: string | null; platform: string | null; appVersion: string | null;
  /** Czy zgłoszenie wysłała zalogowana osoba. */
  fromUser: boolean;
  status: FeedbackStatus; notes: string | null; createdAt: string;
  /** Zdjęcia i nagrania (adresy do podglądu; nagrania kończą się na .mp4 / .mov / .webm w parametrze k). */
  photos?: string[];
  /** Imię testera, jeśli zgłosiła osoba z zapisów. */
  testerName?: string | null;
}

export interface TesterSignup {
  id: number; name: string; platform: TesterPlatform; device: string | null; city: string | null; motivation: string | null;
  status: TesterStatus; notes: string | null; createdAt: string;
  /** Ma konto w aplikacji (założone z tego urządzenia albo dawnym kodem dla tej osoby). */
  joined?: boolean;
  /** Imię z konta w aplikacji, jeśli już je wpisał(a). */
  accountName?: string | null;
  /** Wyciszony na wspólnym czacie (czyta, nie pisze). */
  muted?: boolean;
  /** 5.12.2026: kiedy ostatnio była na stronie – /testy albo aplikacja (późniejsze z obu). */
  lastActive?: string | null;
  lastActiveTesty?: string | null;
  lastActiveApp?: string | null;
  /** Konto w aplikacji połączone z zapisem (do „Profile na Nexo”). */
  accountId?: string | null;
  hasPassword?: boolean;
  /** Wiadomości na czacie testerów i zgłoszenia błędów / pomysłów. */
  chatMessages?: number;
  reports?: number;
  /** 7.12.2026: nieprzeczytane wiadomości tej osoby w rozmowie prywatnej z moderatorem. */
  privateUnread?: number;
}

/** Konto w aplikacji widziane w panelu („Profile na Nexo”, 5.12.2026). Bez płci i tego, kogo ktoś szuka. */
export interface AdminProfile {
  id: string; name: string | null; bio: string | null; city: string | null; age: number | null; photoUrl: string | null;
  status: string; step: string; verified: boolean; createdAt: string; lastActive: string | null;
  joinedVia: string | null; testerName: string | null; lang: string; tags: string[];
  yes: number; no: number; matches: number; messages: number; reported: number;
}

/** Wiadomość na wspólnym czacie testerów. author – imię (moderator to „Nexo”), mine – moja wiadomość. */
export interface TesterChatMessage { id: number; from: 'tester' | 'admin'; testerId?: number | null; author?: string; mine?: boolean; body: string; /** Zdjęcia (od 6.12.2026 kilka w jednej wiadomości) – adresy podpisane. */ photos?: string[]; accessCode: string | null; createdAt: string }
export interface TesterChat { name: string; joined: boolean; hasPassword?: boolean; /** Moderator wyłączył tej osobie pisanie na czacie. */ muted?: boolean; messages: TesterChatMessage[];
  /** 7.12.2026: rozmowa prywatna z moderatorem – ile w niej wiadomości i ile nieprzeczytanych od moderatora. */
  privateCount?: number; privateUnread?: number }
/** Rozmowa prywatna moderatora z testerem na liście w panelu (7.12.2026). */
export interface PrivateThread { testerId: number; name: string; total: number; unread: number; last: { from: 'tester' | 'admin'; body: string; createdAt: string } | null }

export interface ModerationItem {
  id: number; source: 'report' | 'auto'; status: 'open' | 'cleared' | 'banned'; createdAt: string; reviewedAt: string | null; notes: string | null;
  userId: string; userName: string | null; userStatus: string | null;
  reason: ReportReason | null; details: string | null; reporterName: string | null;
  matchedTerms: string[] | null; message: string | null;
}

/** Wspólny kod testerów i konta nim założone. */
export interface TesterCodeInfo {
  code: string;
  /** Wszystkie konta w aplikacji / założone tym kodem. */
  total: number;
  count: number;
  accounts: { id: string; name: string | null; status: string; createdAt: string; testerName: string | null }[];
}

/** Licznik „Dziś” w panelu (doba w Polsce). */
export interface DayCounts { osoby: number; decyzje: number; dopasowania: number; wiadomosci: number; noweKonta: number }
export interface AdminToday { dzis: DayCounts; wczoraj: DayCounts; wszystkieKonta: number }
/** Lista przed premierą: stan ustawień i rzeczy do przejrzenia. */
export interface LaunchChecklist { stronaWlaczona: boolean; rejestracjaOtwarta: boolean; karencja: boolean; zgloszoneOsoby: number; weryfikacje: number; noweBledy: number; noweZdjecia?: number; przyklad?: boolean; blokady?: number }

/** Nowe zdjęcie profilu do przejrzenia w panelu (12.12.2026). `others` – pozostałe zdjęcia tej osoby. */
export interface PhotoReviewItem { key: string; userId: string; name: string | null; createdAt: string; main: boolean; status: string | null; verified: boolean; url: string | null; others: string[] }
export type PhotoReviewAction = 'ok' | 'remove' | 'ban';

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
  /** Wspólny kod testerów (wielokrotny) i konta nim założone; renew – nowy kod zamiast starego. */
  testerCode(renew?: boolean): Promise<TesterCodeInfo>;
  /** Wspólny czat testerów – moderator pisze jako „Nexo”. */
  groupChat(after?: number): Promise<TesterChatMessage[]>;
  /** Wiadomość z tekstem i/lub zdjęciami (uri z galerii, kodowane ponownie do JPEG; najwyżej 6). */
  groupSend(body: string, photos?: string[]): Promise<void>;
  /** Wszystkie konta w aplikacji („Profile na Nexo”). */
  listProfiles(): Promise<AdminProfile[]>;
  /** Powiadomienia na telefon dla właściciela (wiadomości testerów, zapisy, zgłoszenia). */
  push(subscription: PushSubscriptionJSON | null, endpoint?: string): Promise<void>;
  pushTest(): Promise<PushTestResult>;
  /** 7.12.2026: rozmowy prywatne z testerami – lista, wiadomości z jedną osobą, wysyłka, przeczytane, usunięcie. */
  privateThreads(): Promise<PrivateThread[]>;
  privateChat(testerId: number, after?: number): Promise<TesterChatMessage[]>;
  privateSend(testerId: number, body: string, photos?: string[]): Promise<void>;
  privateRead(testerId: number): Promise<void>;
  privateDelete(id: number): Promise<void>;
  /** Moderacja czatu: usuwa wiadomość u wszystkich. */
  deleteGroupMessage(id: number): Promise<void>;
  /** Wycisza osobę na czacie (dalej czyta) albo przywraca pisanie. */
  muteTester(id: number, muted: boolean): Promise<void>;
  /** Nowe hasło testera (pokazane raz moderatorowi). */
  resetTesterPassword(id: number): Promise<string>;
  listModeration(): Promise<ModerationItem[]>;
  resolveModeration(id: number, decision: 'cleared' | 'banned', notes: string, flagReporter: boolean): Promise<void>;
  listFeedback(): Promise<FeedbackItem[]>;
  setFeedbackStatus(id: number, status: FeedbackStatus, notes: string): Promise<void>;
  listTesters(): Promise<TesterSignup[]>;
  setTesterStatus(id: number, status: TesterStatus, notes: string): Promise<void>;
  /** Usuwa osobę z zapisu do testów (z jej wiadomościami na czacie); konto w aplikacji zostaje. */
  deleteTester(id: number): Promise<void>;
  /** Selfie czekające na weryfikację i decyzja (approve = znaczek, inaczej osoba może spróbować ponownie). */
  listVerifications(): Promise<VerificationItem[]>;
  resolveVerification(userId: string, approve: boolean): Promise<void>;
  /** Nowe zdjęcia profilu (12.12.2026): „W porządku”, „Usuń zdjęcie”, „Usuń i zablokuj konto”. */
  listNewPhotos(): Promise<PhotoReviewItem[]>;
  resolveNewPhoto(key: string, action: PhotoReviewAction): Promise<void>;
  /** Licznik „Dziś” (i wczoraj dla porównania). */
  today(): Promise<AdminToday>;
  /** Lista przed premierą i przełącznik karencji nowych kont. */
  launchChecklist(): Promise<LaunchChecklist>;
  setGrace(on: boolean): Promise<void>;
  /** Zdejmuje blokady po złych kodach (logowanie, kod dostępu, zakładanie kont) ze wszystkich adresów. */
  clearLocks(): Promise<void>;
  /** Profil przykładowy „Szymon” na prawdziwej stronie (12.12.2026). */
  setPreviewProfile(on: boolean): Promise<void>;
  /** Błędy z telefonów (10.12.2026) i ich usuwanie (jedna grupa albo wszystkie). */
  clientErrors(): Promise<ClientErrorGroup[]>;
  clearClientErrors(group?: { message: string; screen: string | null }): Promise<void>;
  /** Lejek: konto → quiz → decyzja → dopasowanie → wiadomość. */
  funnel(): Promise<AdminFunnel>;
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
  /** 12.12.2026: klucze dostępu – logowanie bez kodu, dodawanie i usuwanie w Ustawieniach (tylko web). */
  signInWithPasskey(): Promise<void>;
  passkeys(): Promise<PasskeyInfo[]>;
  addPasskey(): Promise<void>;
  removePasskey(id: string): Promise<void>;
  /** Nowy kod konta – stary przestaje działać, inne urządzenia są wylogowane. */
  newAccountCode(): Promise<string>;
  signOut(): Promise<void>;
  hasSession(): Promise<boolean>;
  onAuthChange(cb: () => void): () => void;

  getMe(): Promise<Me | null>;
  submitAgeAndConsents(input: { birthdate: string; specialCategory: boolean; ageDeclaration: boolean }): Promise<void>;
  saveProfile(input: ProfileInput): Promise<void>;
  saveQuiz(answers: number[], tags: string[]): Promise<void>;
  /** Pytania w profilu (do 3 odpowiedzi). */
  saveProfilePrompts(prompts: ProfilePrompt[]): Promise<void>;
  /** Tryb przerwy – znikasz z propozycji, rozmowy zostają. */
  setBreak(on: boolean): Promise<void>;
  /** Własna wyspa (13.12.2026). */
  saveIsland(prefs: IslandPrefs): Promise<IslandPrefs>;
  /** „Pobierz moje dane” (RODO art. 15 i 20): wszystko o Tobie w jednym obiekcie (zapisywanym jako JSON). */
  exportMyData(): Promise<unknown>;
  /** Błąd zauważony w aplikacji – trafia do panelu (bez danych z formularzy). */
  reportClientError(e: ClientErrorInput): Promise<void>;
  /** Gust: wygląd i styl życia (wszystko opcjonalne). */
  saveLooks(looks: Record<string, string>, lookPrefs: Record<string, string[]>): Promise<void>;
  markHowItWorksSeen(): Promise<void>;
  /** Zapisuje przesunięcia (także kolejne rundy treningu po rejestracji) i przelicza model. */
  saveTraining(swipes: { profileId: string; liked: boolean }[]): Promise<{ confidence: number }>;
  /** Id profili przykładowych, które już oceniono. */
  getTrainedIds(): Promise<string[]>;
  completeOnboarding(): Promise<void>;
  updateAgeRange(minAge: number, maxAge: number): Promise<void>;
  /** Weryfikacja selfie: stan i wysłanie selfie do moderatora. */
  getVerification(): Promise<VerificationStatus>;
  submitVerification(selfieUri: string): Promise<VerificationStatus>;

  getDiscover(): Promise<Card[]>;
  getPending(): Promise<Card[]>;
  getCard(userId: string): Promise<Card | null>;
  decide(userId: string, decision: 'approve' | 'reject'): Promise<{ matchId: string | null }>;
  /** Cofa ostatnią decyzję (tylko najnowszą i tylko bez iskry) – osoba wraca do propozycji. */
  undoDecision(userId: string): Promise<void>;
  /** Druga szansa (10.12.2026): raz na 30 dni jedna osoba, która dostała „nie”, choć macie ≥ 80% dopasowania. */
  secondChance(): Promise<Card | null>;
  answerSecondChance(userId: string, decision: 'approve' | 'reject'): Promise<{ matchId: string | null }>;

  listSparks(): Promise<Spark[]>;
  listMessages(matchId: string): Promise<Message[]>;
  sendMessage(matchId: string, body: string): Promise<void>;
  /** Rozmowa przeczytana do ostatniej wiadomości (zeruje licznik przy „Czaty”). */
  markRead(matchId: string): Promise<void>;
  subscribeMessages(matchId: string, cb: (m: Message) => void): () => void;
  /** „Przeczytane” i „pisze…” (10.12.2026). */
  chatState(matchId: string): Promise<ChatState>;
  /** Zgłoszenie „piszę” (aplikacja wysyła najwyżej co kilka sekund). */
  setTyping(matchId: string): Promise<void>;
  /** „Zakończ z szacunkiem”: gotowe pożegnanie (indeks w GOODBYES) albo własny tekst; rozmowa zamyka się u obu. */
  endChat(matchId: string, goodbye: { preset?: number; text?: string }): Promise<void>;
  /** Schowanie zakończonej rozmowy z listy Czatów (tylko u siebie). */
  hideChat(matchId: string): Promise<void>;
  /** Wyspa na żywo (odpytywana co kilka sekund). */
  liveStatus(): Promise<LiveStatus>;
  /** Zdjęcia profilu (11.12.2026): dodaj na koniec (najwyżej 6), usuń albo ustaw jako główne. Zwraca całą listę. */
  addPhoto(uri: string): Promise<string[]>;
  changePhoto(index: number, action: 'remove' | 'main'): Promise<string[]>;
  /** Reakcja na wiadomość (to samo emoji drugi raz albo null zdejmuje). */
  react(matchId: string, messageId: string, emoji: string | null): Promise<void>;
  /** Wiadomość głosowa (nagranie z przeglądarki). */
  sendVoice(matchId: string, audio: Blob, ms: number): Promise<void>;
  getPairQuestion(matchId: string): Promise<PairQuestionState>;
  answerPairQuestion(matchId: string, answer: number): Promise<PairQuestionState>;
  /** „Idę na randkę”: zapis miejsca i godziny (zastępuje poprzedni plan w tej rozmowie). */
  planDate(matchId: string, place: string, at: string): Promise<DatePlan | null>;
  /** Odpowiedź na „Wszystko OK?” (ok = true / potrzebuję pomocy = false) albo odwołanie planu. */
  answerDate(id: string, answer: 'ok' | 'help' | 'cancel'): Promise<void>;

  report(userId: string, matchId: string | null, reason: ReportReason, details: string): Promise<void>;
  block(userId: string): Promise<void>;
  /** „Znaleźliśmy się”: propozycja przejścia na inną aplikację; druga osoba potwierdza. Konta zostają. */
  requestFoundEachOther(matchId: string, app: FoundApp): Promise<void>;
  cancelFoundEachOther(matchId: string): Promise<void>;
  confirmFoundEachOther(matchId: string): Promise<void>;

  getConsents(): Promise<Consent[]>;
  withdrawConsent(kind: Consent['kind']): Promise<void>;
  setPushEnabled(token: string | null): Promise<void>;
  /** 12.12.2026: powiadomienia w wersji webowej (Web Push) dla konta randkowego; subscription null = wyłącz to urządzenie. */
  webPush(subscription: PushSubscriptionJSON | null, endpoint?: string): Promise<void>;
  webPushTest(): Promise<PushTestResult>;
  deleteAccount(): Promise<void>;

  /** Czy na tym urządzeniu można zgłaszać problemy (zalogowane konto albo zapis do testów). */
  canReport(): Promise<boolean>;
  /** Zgłoszenie problemu / pomysłu – tylko testerzy (zapis do testów albo konto). */
  /** photoUris: do 3 zrzutów ekranu z urządzenia (zmniejszane, bez metadanych). */
  submitFeedback(input: FeedbackInput, media: FeedbackMedia[]): Promise<void>;
  /** Zapis do naboru testerów – bez logowania. Zapamiętuje na urządzeniu przepustkę do czatu. */
  signupTester(input: TesterInput): Promise<void>;
  /** Czat zapisanej osoby z Tobą (null = na tym urządzeniu nikt się nie zapisał). */
  testerChat(after?: number): Promise<TesterChat | null>;
  /** Wiadomość na czat testerów: tekst i/lub zdjęcia (6.12.2026 – podgląd i podpis przed wysłaniem). */
  testerSend(body: string, photos?: string[]): Promise<void>;
  /** 7.12.2026: rozmowa prywatna testera z moderatorem (widzi ją tylko ta osoba i moderator). */
  testerPrivate(after?: number): Promise<TesterChatMessage[]>;
  testerPrivateSend(body: string, photos?: string[]): Promise<void>;
  testerPrivateRead(): Promise<void>;
  testerPrivateDelete(id: number): Promise<void>;
  /** Usuwa własną wiadomość z czatu testerów (u wszystkich). */
  testerDeleteMessage(id: number): Promise<void>;
  /** Wejście do czatu imieniem i hasłem (inne urządzenie). */
  testerLogin(name: string, password: string): Promise<void>;
  testerSetPassword(password: string): Promise<void>;
  /** Wejście do czatu testerów kontem z aplikacji (konto połączone z zapisem) – bez hasła. */
  testerFromAccount(): Promise<void>;
  /** Zapomnij zapis na tym urządzeniu. */
  testerLogout(): Promise<void>;
  /** Web Push (5.12.2026): klucz publiczny VAPID serwera (null = brak, np. w demo). */
  pushKey(): Promise<string | null>;
  /** Zapis / wyłączenie powiadomień na telefon dla testera (subscription null = wyłącz to urządzenie). */
  testerPush(subscription: PushSubscriptionJSON | null, endpoint?: string): Promise<void>;
  /** Próbne powiadomienie na urządzenia tego testera (z odpowiedzią usługi push). */
  testerPushTest(): Promise<PushTestResult>;
  admin: AdminApi;
}

/** Wynik próbnego powiadomienia: ile przyjęto i co odpowiedziała usługa push (Apple, Google…) dla każdego urządzenia. */
export interface PushTestResult {
  sent: number;
  results: { service: string; status: number; info: string }[];
}
