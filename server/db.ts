// Schemat bazy D1 (SQLite). Tabele tworzą się same przy pierwszym zapytaniu – tak jak na stronie fotograficznej.
// Zasada: minimalizacja danych. Płeć i to, kogo ktoś szuka (RODO art. 9), są wyłącznie zaszyfrowane (ATTR_KEY).
import type { D1Database } from './types';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS profiles (
     id TEXT PRIMARY KEY, code_hash TEXT UNIQUE NOT NULL,
     display_name TEXT, bio TEXT, city TEXT, photo_key TEXT,
     status TEXT NOT NULL DEFAULT 'onboarding', onboarding_step TEXT NOT NULL DEFAULT 'age',
     created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS ix_sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS profile_private (
     user_id TEXT PRIMARY KEY, birthdate TEXT NOT NULL, min_age INTEGER NOT NULL DEFAULT 18, max_age INTEGER NOT NULL DEFAULT 35,
     false_reports INTEGER NOT NULL DEFAULT 0, last_suggestion_push_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS sensitive_attributes (user_id TEXT PRIMARY KEY, gender_enc TEXT NOT NULL, seeking_enc TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS consents (
     id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, kind TEXT NOT NULL, version TEXT NOT NULL,
     granted_at TEXT NOT NULL, withdrawn_at TEXT)`,
  `CREATE INDEX IF NOT EXISTS ix_consents ON consents (user_id, kind)`,
  `CREATE TABLE IF NOT EXISTS quiz_responses (user_id TEXT PRIMARY KEY, answers TEXT NOT NULL, tags TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS training_swipes (user_id TEXT NOT NULL, profile_id TEXT NOT NULL, liked INTEGER NOT NULL, created_at TEXT NOT NULL,
     PRIMARY KEY (user_id, profile_id))`,
  `CREATE TABLE IF NOT EXISTS preference_models (user_id TEXT PRIMARY KEY, model TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS suggestions (
     id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, candidate_id TEXT NOT NULL, kind TEXT NOT NULL,
     score INTEGER NOT NULL, breakdown TEXT NOT NULL, shared_tags TEXT NOT NULL, batch_date TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, UNIQUE (user_id, candidate_id))`,
  `CREATE INDEX IF NOT EXISTS ix_suggestions_cand ON suggestions (candidate_id)`,
  `CREATE TABLE IF NOT EXISTS decisions (actor_id TEXT NOT NULL, target_id TEXT NOT NULL, decision TEXT NOT NULL, source TEXT NOT NULL,
     created_at TEXT NOT NULL, PRIMARY KEY (actor_id, target_id))`,
  `CREATE INDEX IF NOT EXISTS ix_decisions_target ON decisions (target_id)`,
  `CREATE TABLE IF NOT EXISTS matches (
     id TEXT PRIMARY KEY, user_a TEXT NOT NULL, user_b TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'rules_pending',
     found_request_by TEXT, created_at TEXT NOT NULL, UNIQUE (user_a, user_b))`,
  `CREATE INDEX IF NOT EXISTS ix_matches_b ON matches (user_b)`,
  `CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, match_id TEXT NOT NULL, sender_id TEXT NOT NULL,
     body TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS ix_messages ON messages (match_id, id)`,
  `CREATE TABLE IF NOT EXISTS blocks (blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (blocker_id, blocked_id))`,
  `CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id TEXT, reported_id TEXT NOT NULL, match_id TEXT,
     reason TEXT NOT NULL, details TEXT, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS moderation_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, source TEXT NOT NULL,
     report_id INTEGER, message_id INTEGER, matched_terms TEXT, status TEXT NOT NULL DEFAULT 'open', reviewed_at TEXT, notes TEXT,
     created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS push_tokens (user_id TEXT NOT NULL, token TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, token))`,
  `CREATE TABLE IF NOT EXISTS deletion_log (id INTEGER PRIMARY KEY AUTOINCREMENT, reason TEXT NOT NULL, deleted_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, kind TEXT NOT NULL, message TEXT NOT NULL,
     contact_email TEXT, platform TEXT, app_version TEXT, status TEXT NOT NULL DEFAULT 'nowe', admin_notes TEXT, created_at TEXT NOT NULL)`,
  // 29.11.2026: zapisy do testów bez e-maila (imię + platforma i urządzenie) – zastępuje tabelę tester_signups
  `CREATE TABLE IF NOT EXISTS testers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, platform TEXT NOT NULL,
     device TEXT, city TEXT, motivation TEXT, status TEXT NOT NULL DEFAULT 'nowy', admin_notes TEXT, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS proby (ip TEXT NOT NULL, rodzaj TEXT NOT NULL, czas INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS ix_proby ON proby (ip, rodzaj, czas)`,
  `CREATE TABLE IF NOT EXISTS ustawienia (klucz TEXT PRIMARY KEY, wartosc TEXT NOT NULL)`,
  // 29.11.2026: gust – wygląd i styl życia (własne cechy i co się podoba), opcjonalnie
  `CREATE TABLE IF NOT EXISTS looks (user_id TEXT PRIMARY KEY, own TEXT NOT NULL, likes TEXT NOT NULL, updated_at TEXT NOT NULL)`,
];


// 29.11.2026: kody dostępu z panelu – przy zamkniętej rejestracji konto tylko z kodem (jednorazowy; w bazie HMAC
// i ostatnie 4 znaki do rozpoznania na liście). Inna nazwa niż dawne „invites”, które są usuwane przy starcie.
SCHEMA.push(`CREATE TABLE IF NOT EXISTS access_codes (id INTEGER PRIMARY KEY AUTOINCREMENT, code_hash TEXT UNIQUE NOT NULL, hint TEXT NOT NULL,
  note TEXT, created_at TEXT NOT NULL, used_at TEXT, revoked_at TEXT)`);

// 29.11.2026: sesje testerów (wejście imieniem i hasłem na kolejnych urządzeniach)
SCHEMA.push('CREATE TABLE IF NOT EXISTS tester_sessions (token_hash TEXT PRIMARY KEY, tester_id INTEGER NOT NULL, created_at TEXT NOT NULL)');

// 3.12.2026: wspólny czat wszystkich osób zapisanych do testów i moderatora (zastępuje czaty 1:1 w panelu)
SCHEMA.push(`CREATE TABLE IF NOT EXISTS group_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, tester_id INTEGER, sender TEXT NOT NULL,
  body TEXT NOT NULL, created_at TEXT NOT NULL)`);

// 4.12.2026: weryfikacja selfie – moderator porównuje selfie ze zdjęciem profilu; po decyzji selfie jest usuwane z R2
SCHEMA.push(`CREATE TABLE IF NOT EXISTS verifications (user_id TEXT PRIMARY KEY, selfie_key TEXT, status TEXT NOT NULL,
  created_at TEXT NOT NULL, reviewed_at TEXT)`);

// 5.12.2026: powiadomienia na telefon przez przeglądarkę (Web Push) – testerzy (/testy) i właściciel (/admin).
// Ta sama przeglądarka może być zapisana jako tester i jako panel (jeden service worker), stąd klucz (endpoint, kind).
SCHEMA.push(`CREATE TABLE IF NOT EXISTS web_push (endpoint TEXT NOT NULL, kind TEXT NOT NULL, tester_id INTEGER, p256dh TEXT NOT NULL,
  auth TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (endpoint, kind))`);

// 12.12.2026: klucze dostępu (passkey) – logowanie bez kodu konta; wyzwania jednorazowe na 5 minut
SCHEMA.push(`CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, public_key TEXT NOT NULL, alg INTEGER NOT NULL,
  sign_count INTEGER NOT NULL DEFAULT 0, device TEXT, created_at TEXT NOT NULL, last_used_at TEXT)`);
SCHEMA.push('CREATE INDEX IF NOT EXISTS passkeys_user ON passkeys (user_id)');
SCHEMA.push('CREATE TABLE IF NOT EXISTS passkey_challenges (challenge TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id TEXT, created_at TEXT NOT NULL)');

// 12.12.2026: nowe zdjęcia profilu do przejrzenia w panelu (po decyzji wiersz znika; zdjęcie usunięte przez osobę też)
SCHEMA.push('CREATE TABLE IF NOT EXISTS photo_reviews (photo_key TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL)');

// 7.12.2026: prywatne rozmowy moderatora z pojedynczym testerem (obok wspólnego czatu; dawne czaty 1:1 usunięto 3.12.2026)
SCHEMA.push(`CREATE TABLE IF NOT EXISTS private_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, tester_id INTEGER NOT NULL, sender TEXT NOT NULL,
  body TEXT NOT NULL, photo_keys TEXT, created_at TEXT NOT NULL)`);
SCHEMA.push('CREATE INDEX IF NOT EXISTS private_messages_tester ON private_messages (tester_id, id)');
// 8.12.2026: reakcje na wiadomości (jedna na osobę), pytanie dnia dla pary, „Idę na randkę” z pytaniem „Wszystko OK?”
SCHEMA.push(`CREATE TABLE IF NOT EXISTS message_reactions (message_id INTEGER NOT NULL, user_id TEXT NOT NULL, emoji TEXT NOT NULL,
  created_at TEXT NOT NULL, PRIMARY KEY (message_id, user_id))`);
SCHEMA.push(`CREATE TABLE IF NOT EXISTS pair_answers (match_id TEXT NOT NULL, day TEXT NOT NULL, user_id TEXT NOT NULL, question INTEGER NOT NULL,
  answer INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (match_id, day, user_id))`);
SCHEMA.push(`CREATE TABLE IF NOT EXISTS date_plans (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, match_id TEXT NOT NULL,
  place TEXT NOT NULL, at TEXT NOT NULL, created_at TEXT NOT NULL, pushed INTEGER NOT NULL DEFAULT 0, answer TEXT, answered_at TEXT)`);
SCHEMA.push('CREATE INDEX IF NOT EXISTS date_plans_user ON date_plans (user_id, match_id)');

// 10.12.2026: błędy z telefonów (aplikacja, /testy, panel) i serwera – trafiają do panelu, starsze niż 30 dni znikają
SCHEMA.push(`CREATE TABLE IF NOT EXISTS client_errors (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, message TEXT NOT NULL,
  screen TEXT, device TEXT, version TEXT, user_id TEXT, tester_id INTEGER, created_at TEXT NOT NULL)`);
SCHEMA.push('CREATE INDEX IF NOT EXISTS client_errors_time ON client_errors (created_at)');
// 10.12.2026: „Twój typ się zmienia” – migawka modelu gustu raz w miesiącu (miesiąc w Polsce, np. 2026-12).
SCHEMA.push(`CREATE TABLE IF NOT EXISTS type_snapshots (user_id TEXT NOT NULL, month TEXT NOT NULL, target TEXT NOT NULL,
  confidence REAL NOT NULL, liked_tags TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, month))`);

/** Kolumny dopisane później do istniejących tabel (błąd = kolumna już jest). */
const COLUMNS = [
  // 29.11.2026: hasło testera (PBKDF2 z solą i pieprzem)
  'ALTER TABLE testers ADD COLUMN password_hash TEXT',
  // 29.11.2026: zgłoszenia tylko od testerów – kto wysłał (osoba z zapisów)
  'ALTER TABLE feedback ADD COLUMN tester_id INTEGER',
  // 29.11.2026: przepustka testera do czatu (HMAC losowego tokenu z jego urządzenia)
  'ALTER TABLE testers ADD COLUMN token_hash TEXT',
  // 29.11.2026: kod dostępu wysłany konkretnej osobie z zapisów do testów
  'ALTER TABLE access_codes ADD COLUMN tester_id INTEGER',
  // 29.11.2026: zrzuty ekranu w zgłoszeniach problemów (klucze plików w R2, JSON)
  'ALTER TABLE feedback ADD COLUMN photos TEXT',
  // 29.11.2026: kody zaproszeń usunięte (wystarcza przełącznik rejestracji)
  'DROP TABLE IF EXISTS invites',
  // 29.11.2026: stare zapisy testerów przenosimy z tymi samymi numerami, bez adresów e-mail;
  // starą tabelę (z e-mailami) usuwamy
  `INSERT OR IGNORE INTO testers (id, name, platform, device, city, motivation, status, admin_notes, created_at)
     SELECT id, COALESCE(name, '(bez imienia)'), platform, device, city, motivation, status, admin_notes, created_at FROM tester_signups`,
  'DROP TABLE tester_signups',
  // 29.11.2026: cechy z gustu pasujące na karcie, nowe zasady rozmowy (głosówki, social media, noc…)
  'ALTER TABLE suggestions ADD COLUMN looks_matched TEXT',
  // 30.11.2026: „Znaleźliśmy się” = obie osoby potwierdzają przejście na inną aplikację (konta zostają)
  'ALTER TABLE matches ADD COLUMN found_app TEXT',
  'ALTER TABLE matches ADD COLUMN found_confirmed_at TEXT',
  // 3.12.2026: jeden wspólny kod dla testerów – którym kodem powstało konto i z którego zapisu do testów
  'ALTER TABLE profiles ADD COLUMN joined_via TEXT',
  'ALTER TABLE profiles ADD COLUMN tester_id INTEGER',
  // 3.12.2026: porządki – nieużywane od 30.11 zasady rozmowy i od 3.12 czaty 1:1 z testerami
  'DROP TABLE IF EXISTS match_rules',
  'DROP TABLE IF EXISTS tester_messages',
  // 3.12.2026: moderator może wyciszyć osobę na wspólnym czacie testerów
  'ALTER TABLE testers ADD COLUMN muted INTEGER NOT NULL DEFAULT 0',
  // 3.12.2026: do której wiadomości każda strona przeczytała rozmowę (NULL = jeszcze jej nie otworzyła) – licznik przy „Czaty”
  'ALTER TABLE matches ADD COLUMN read_a INTEGER',
  'ALTER TABLE matches ADD COLUMN read_b INTEGER',
  // 4.12.2026: język aplikacji osoby (pl/es) – w nim powiadomienia push
  "ALTER TABLE profiles ADD COLUMN lang TEXT NOT NULL DEFAULT 'pl'",
  // 4.12.2026: znaczek „Zweryfikowane zdjęcie” (selfie zatwierdzone w panelu; nowe zdjęcie profilu go zdejmuje)
  'ALTER TABLE profiles ADD COLUMN verified INTEGER NOT NULL DEFAULT 0',
  // 4.12.2026: dzień ostatniego wejścia (data w Polsce) – licznik „Dziś” w panelu
  'ALTER TABLE profiles ADD COLUMN last_seen TEXT',
  // 4.12.2026: wersja pytań quizu (1 = dawne pytania o tempo i humor, 2 = psychologiczne) – starsze odpowiedzi trzeba powtórzyć
  'ALTER TABLE quiz_responses ADD COLUMN version INTEGER NOT NULL DEFAULT 1',
  // 5.12.2026: zdjęcia na czacie testerów (klucz pliku w R2 `g/…`; treść może być wtedy pusta)
  'ALTER TABLE group_messages ADD COLUMN photo_key TEXT',
  // 5.12.2026: kiedy ostatnio ktoś był na stronie (dokładny czas, zapis najwyżej co 2 minuty) – panel: „aktywny 5 min temu”
  'ALTER TABLE testers ADD COLUMN last_active_at TEXT',
  'ALTER TABLE profiles ADD COLUMN last_active_at TEXT',
  // 6.12.2026: kilka zdjęć w jednej wiadomości czatu testerów, z podpisem (JSON z kluczami R2; dawne wiadomości – photo_key)
  'ALTER TABLE group_messages ADD COLUMN photo_keys TEXT',
  // 7.12.2026: prywatne rozmowy z testerami – do której wiadomości przeczytał tester, a do której moderator
  'ALTER TABLE testers ADD COLUMN private_read INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE testers ADD COLUMN private_admin_read INTEGER NOT NULL DEFAULT 0',
  // 8.12.2026: wiadomości głosowe (plik w R2 `a/<para>/…`, długość w ms), ostrzeżenie przed oszustwem (money/account/link),
  // przypomnienie o cichej rozmowie (kiedy ostatnio wysłane – raz na ciszę)
  "ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text'",
  'ALTER TABLE messages ADD COLUMN audio_key TEXT',
  'ALTER TABLE messages ADD COLUMN audio_ms INTEGER',
  'ALTER TABLE messages ADD COLUMN warn TEXT',
  'ALTER TABLE matches ADD COLUMN nudged_at TEXT',
  // 10.12.2026: pytania w profilu (JSON [{q, a}], do 3), tryb przerwy (znika z propozycji, rozmowy zostają),
  // „pisze…” w rozmowie (kiedy ostatnio każda strona pisała), podsumowanie tygodnia (kiedy ostatnio wysłane)
  'ALTER TABLE profiles ADD COLUMN prompts TEXT',
  // 13.12.2026: własna wyspa – kafelki i to, co pokazuje zamknięta pigułka (JSON, shared/island.ts)
  'ALTER TABLE profiles ADD COLUMN island TEXT',
  'ALTER TABLE profiles ADD COLUMN on_break INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE matches ADD COLUMN typing_a TEXT',
  'ALTER TABLE matches ADD COLUMN typing_b TEXT',
  'ALTER TABLE profile_private ADD COLUMN last_weekly_push_at TEXT',
  // 10.12.2026: „Zakończ z szacunkiem” (kto i kiedy zakończył, kto schował rozmowę z listy), „Druga szansa” (kiedy ostatnio pokazana)
  'ALTER TABLE matches ADD COLUMN ended_by TEXT',
  'ALTER TABLE matches ADD COLUMN ended_at TEXT',
  'ALTER TABLE matches ADD COLUMN hidden_a INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE matches ADD COLUMN hidden_b INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE profile_private ADD COLUMN second_chance_at TEXT',
  'ALTER TABLE profile_private ADD COLUMN second_chance_id TEXT',
  // 11.12.2026: dodatkowe zdjęcia profilu (JSON z kluczami R2, główne zostaje w photo_key)
  'ALTER TABLE profiles ADD COLUMN photo_keys TEXT',
  // 12.12.2026: powiadomienia w przeglądarce także dla kont randkowych (web_push.kind = 'user')
  'ALTER TABLE web_push ADD COLUMN user_id TEXT',
];

let ready = false;

export async function ensureSchema(db: D1Database): Promise<void> {
  if (ready) return;
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
  for (const q of COLUMNS) {
    try {
      await db.prepare(q).run();
    } catch {
      // kolumna już jest
    }
  }
  ready = true;
}

/** Tylko do testów: ponowne tworzenie tabel w nowej bazie. */
export function resetSchemaFlag() {
  ready = false;
}

/** Tabele z danymi osoby – usuwane razem z kontem (odpowiednik kaskady w Postgresie). */
export const USER_TABLES: [string, string][] = [
  ['sessions', 'user_id'], ['profile_private', 'user_id'], ['sensitive_attributes', 'user_id'], ['consents', 'user_id'],
  ['quiz_responses', 'user_id'], ['training_swipes', 'user_id'], ['preference_models', 'user_id'],
  ['suggestions', 'user_id'], ['suggestions', 'candidate_id'], ['decisions', 'actor_id'], ['decisions', 'target_id'],
  ['blocks', 'blocker_id'], ['blocks', 'blocked_id'], ['reports', 'reported_id'],
  ['moderation_queue', 'user_id'], ['push_tokens', 'user_id'], ['looks', 'user_id'], ['verifications', 'user_id'],
  ['message_reactions', 'user_id'], ['pair_answers', 'user_id'], ['date_plans', 'user_id'], ['client_errors', 'user_id'], ['type_snapshots', 'user_id'],
  ['web_push', 'user_id'], ['passkeys', 'user_id'], ['passkey_challenges', 'user_id'], ['photo_reviews', 'user_id'],
];
