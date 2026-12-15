# Nexo

Aplikacja randkowa (Expo / React Native). Strona: https://nexo-1sr.pages.dev (panel: /admin, zapis do testów: /testy).
Cloudflare Pages (strona + API `functions/` → `server/app.ts`, baza D1 `DB`, zdjęcia R2 `ZDJECIA`),
buduje się sama z `master` (`npm run build:cloudflare`, katalog `dist`), tak jak strona fotograficzna.
Publiczną wersję demo na GitHub Pages usunięto 29.11.2026. Tryb demo (`EXPO_PUBLIC_DEMO_MODE`, `src/lib/api/demo.ts`)
został tylko do pracy lokalnej i testów – domyślnie `npx expo start` startuje w demo.

## Sposób pracy

- Rozmowa **po polsku**. Komentarze i commity po polsku, w konwencji projektu.
- **Przed wysłaniem na `master` zawsze pytaj** (decyzja właściciela 3.12.2026, zastępuje „bez pytania” z 30.11.2026).
  Gotową i sprawdzoną zmianę (`npx tsc --noEmit`, `npx jest`, wygląd w przeglądarce 393 × 852) commituj i wysyłaj na gałąź roboczą,
  pokaż, co się zmieniło, i zapytaj, czy wysłać na `master` – strona przebudowuje się z niego sama w 1–2 minuty.
- Podagenci do lekkiej pracy: tańszy model (ustawione w `.claude/settings.json`).

## Backend (Cloudflare)

- Serwer (od 12.12.2026 podzielony): `server/app.ts` – tylko wejście (`handle`, wyłączona strona, błędy); `server/core.ts` – sesja, ustawienia,
  zdjęcia, lista adresów (`route`); `server/matching.ts` – pula, propozycje, `sweep`, powiadomienia (`sendPush`), karty; `server/routes/*.ts` – adresy
  według tematu (`account`, `discover`, `chat`, `feedback`, `testers`, `push`, `panel`, `passkeys`); nowy plik w `routes/` dopisać jako `import` w `app.ts`.
  `server/db.ts` – tabele D1 (tworzą się same przy pierwszym zapytaniu,
  nowe kolumny dopisywać przez `ALTER TABLE` w `ensureSchema`, jak w `functions/_lib.js` strony foto).
- Sekrety w Cloudflare (Settings → Variables and Secrets): `CODE_PEPPER` (skróty kodów kont i sesji), `ATTR_KEY`
  (szyfrowanie płci i tego, kogo ktoś szuka – RODO art. 9), `ADMIN_KEY` (hasło panelu). Zmiana `CODE_PEPPER`
  unieważnia wszystkie kody kont, zmiana `ATTR_KEY` – zaszyfrowane dane. Nie zmieniać po starcie.
- **Zamknięte testy (3.12.2026, wcześniej kody jednorazowe):** rejestracja domyślnie zamknięta – nowe konto tylko z **jednym wspólnym
  kodem testerów** `DOST-XXXX-XXXX` (ustawienie `kod_testow`, widoczny w panelu, działa wiele razy; „Nowy kod” unieważnia stary).
  Konta nim założone mają `profiles.joined_via = 'wspolny'` – panel pokazuje ich liczbę i listę. Dawne jednorazowe kody (`access_codes`) nadal działają.
  Bez blokady po złych kodach (14.12.2026, prośba właściciela); kod z dopiskiem `NEXO-` przed `DOST-` też przechodzi (`normalizeAccessCode`).
  Przełącznik otwiera rejestrację dla wszystkich. Nabór bez e-maila (tabela `testers`, wymagane urządzenie i od 3.12.2026 nick: imię + pierwsza litera nazwiska + wiek 18–35,
  np. `WiktoriaN20` – `shared/testerNick.ts`, wielkość liter i spacje dowolne, zapis w postaci kanonicznej; tym nickiem też wejście do czatu).
- **Wspólny czat testerów (3.12.2026, zastępuje czaty 1:1):** po zapisie `/testy` pokazuje „Otwórz aplikację”, „Zgłoś błąd” i jedną rozmowę
  wszystkich testerów z moderatorem (tabela `group_messages`; tester `GET/POST /api/tester/czat` z `X-Tester-Token`, panel `/api/panel/grupa`
  – podpis „Nexo”). Konto założone z przepustką testera na urządzeniu (albo wejście na `/testy` zalogowanym) ustawia `profiles.tester_id`
  → w panelu „Ma konto”. Moderacja (3.12.2026): pod wiadomościami w panelu „Usuń” (`POST /api/panel/grupa/usun`) i „Wycisz”
  / „Przywróć pisanie” (`POST /api/panel/testerzy/wycisz`, `testers.muted`; wyciszony czyta, pisanie = `NEXO_TESTER_MUTED`).
  Dawną tabelę `tester_messages` (czaty 1:1) usunięto 3.12.2026.
  **Rozmowy prywatne (7.12.2026, prośba właściciela):** obok wspólnego czatu moderator pisze do jednej osoby – tabela `private_messages`
  (`sender` = `admin`/`tester`, zdjęcia jak na czacie w `photo_keys`), przeczytane: `testers.private_read` / `private_admin_read`.
  Tester na `/testy` (10.12.2026, jak w Messengerze; wcześniej przełącznik „Wspólny czat” / „Prywatnie z Nexo”): lista „Czaty” z dwoma wierszami
  (`ChatRow`: kółko, nazwa, ostatnia wiadomość, godzina, licznik nowych) – „Czat testerów” (nowe liczy telefon: `nexo-czat-grupa-widziane`, przy pierwszym
  wejściu dawne nie są nowe) i „Nexo · prywatnie”; dotknięcie otwiera rozmowę na cały ekran (w rozmowie zwykła wyspa z ‹ i nazwą czatu – `Screen onBack`, bez dużej wyspy z pociągiem
  i bez osobnego nagłówka, bo nad klawiaturą Safari zostaje ok. 320 px; od nagrania właściciela 10.12.2026 bez przewijania strony – `Screen scroll={false}`, okienko `TesterChatList fill`
  między nagłówkiem a polem; przy klawiaturze (trzecie nagranie) cały ekran rozmowy w `position: fixed` dokładnie na `visualViewport` (`useKeyboardViewport`
  w `src/lib/keyboardViewport.ts`), stopka bez marginesu na pasek domowy (`Screen keyboardOpen`), pole bez niebieskiej obwódki przeglądarki; czwarte nagranie: klawiatura rozpoznawana po skupieniu pola i wysokości ekranu (nie tylko `innerHeight`, który na iPhonie też maleje), przy otwartej przesuwanie palcem poza listą zablokowane (`touchmove` bez przesuwania strony, bez czarnych pasów), lista z `overscrollBehavior: contain`; piąte nagranie: wyspa nie przeskakuje – po dotknięciu czatu duża wyspa z pociągiem zwija się w małą, a bańka ‹ wysuwa się z jej lewego brzegu, po ‹ odwrotnie (`Screen islandFrom` → `HeaderPill morphFrom`, `SIZE_MS`; treść wyspy pojawia się w drugiej połowie, przy pierwszym wejściu bez animacji); przy wejściu z nieprzeczytaną od razu otwiera prywatną).
  Wiadomości od Nexo wszędzie ze złotą ramką, złotym kółkiem „n” i podpisem „Nexo · zespół” (`GOLD_PALETTE`, też na różowym /testy).
  Dawniej:
  `GET/POST /api/tester/prywatne`, `…/przeczytane`, `…/usun` (tylko własne); `GET /api/tester/czat` zwraca `privateCount`/`privateUnread`.
  Wyciszenie dotyczy tylko wspólnego czatu (zdjęcie do prywatnej: `/api/tester/czat/zdjecie?prywatne=1`). Panel: kafelek „Prywatne rozmowy”
  (lista od najnowszej z licznikiem, „+ Napisz do testera”), w szczegółach testera „Napisz prywatnie”; `/api/panel/prywatne` (lista, `POST ?tester=`),
  `/api/panel/prywatne/rozmowa?tester=`, `…/przeczytane`, `…/usun`. Powiadomienia push w obie strony. „Usuń z zapisu” usuwa też rozmowę i zdjęcia.
  Długi czat (6.12.2026): `TesterChatList` we własnym przewijanym okienku na wysokość ekranu (`reserve`), otwiera się na najnowszych
  wiadomościach, nowe przewijają w dół, gdy ktoś jest na dole; po przewinięciu w górę przycisk „↓ Najnowsze” / „↓ Nowe wiadomości”.
  `/testy` po wejściu sama zjeżdża do czatu. W panelu od 10.12.2026 (prośba właściciela – ta sama animacja wyspy co na `/testy`) kafelek „Czat testerów” i rozmowa z listy „Prywatne rozmowy” (też „Napisz prywatnie”) otwierają się na cały ekran (`PanelChat` w `admin.tsx`: mała wyspa z ‹ i nazwą, zębatka – ustawienia panelu albo szczegóły osoby, `TesterChatList fill`, pole na dole, klawiatura jak na `/testy`); duża wyspa panelu płynnie zwija się w małą i z powrotem (`islandFrom`).
  Zdjęcia na czacie (5.12.2026, od 6.12.2026 z podglądem): 📷 obok pola (tester i panel) dodaje zdjęcia z galerii (kilka naraz, najwyżej 6 –
  `GROUP_PHOTOS`) do podglądu nad polem (miniatury z ✕, „+”); nic nie wysyła się samo – można dopisać tekst i „Wyślij” wysyła jedną wiadomość.
  Zdjęcia kodowane ponownie do JPEG (bez metadanych), do 3 MB; najpierw każdy plik `POST /api/tester/czat/zdjecie` / `/api/panel/grupa/zdjecie`
  (zwraca klucz R2 `g/t<id>/…` albo `g/n/…`), potem wiadomość `{ body, photos: [klucze] }` – tylko własne, nieużyte klucze.
  `group_messages.photo_keys` (JSON), dawne wiadomości – `photo_key`; API zwraca `photos` (podpisane adresy `/api/zgloszenie-zdjecie`).
  Usunięcie wiadomości / osoby z zapisu usuwa też pliki.
  **Wygląd jak w Messengerze (10.12.2026, prośba właściciela):** serie wiadomości jednej osoby (do 5 min, `RUN_MS`) zgrupowane – małe rogi od strony autora,
  imię nad pierwszą, kółko z inicjałem przy ostatniej (Nexo – różowe „n”), po 30 min przerwy godzina na środku (`stamp`: „14:05”, „wczoraj 9:30”, „3 gru 14:05”),
  własne dymki z gradientem `accent2` → `accent`, same emotki (1–3) duże bez dymka, zdjęcie bez ramki dymka (tekst w dymku pod nim),
  zamiast „Wyślij” okrągły przycisk ze strzałką (`Icon send`).
  W panelu obok każdej wiadomości zawsze widoczne małe kółko „⋯” (od 10.12.2026; 6.12.2026 pigułka „⋯ Opcje” pod wiadomością, wariant C z propozycji A–C; wcześniej czerwone „🗑 Usuń”) – menu
  „Usuń z czatu” (czerwone), przy testerach „Szczegóły osoby”, ✕ zamyka (`MessageActions` w `TesterChat.tsx`); wyciszanie w szczegółach pod zębatką.
  Tester usuwa własne wiadomości (5.12.2026): dotknięcie swojej wiadomości na `/testy` → menu „Usuń z czatu” / ✕ (znika u wszystkich, ze zdjęciem;
  `POST /api/tester/czat/usun`, cudzej nie usunie – 404).
- **Powiadomienia na telefon przez przeglądarkę (5.12.2026, Web Push; od 12.12.2026 też konta randkowe – patrz „Przed testami i premierą”):** karta „Powiadomienia na telefon” (`PushCard`) na `/testy` w okienku „Konto testera” pod ikoną ustawień w wyspie (od 5.12.2026, `bare`)
  (tester dostaje wiadomości moderatora z czatu) i w panelu `/admin` (też pod ikoną ustawień w wyspie, razem z „Zablokuj panel”; wspólne okienko `SettingsSheet`) (właściciel: wiadomości testerów, nowe zapisy, zgłoszenia błędów/pomysłów,
  zgłoszone osoby, selfie do weryfikacji). `server/webpush.ts`: treść szyfrowana (aes128gcm, RFC 8291), podpis VAPID – klucze tworzą się same
  (ustawienie `vapid`, bez sekretu w Cloudflare; zmiana = wszyscy włączają od nowa). Tabela `web_push` (klucz `endpoint` + `kind`), wygasłe (404/410) znikają,
  „Usuń z zapisu” usuwa też powiadomienia testera. Adresy `/api/push/klucz`, `/api/tester/push`, `/api/panel/push`. Service worker `public/sw.js`
  (tylko powiadomienia, bez pamięci podręcznej), `src/lib/webPush.ts`. Na iPhonie tylko ze strony dodanej do ekranu początkowego (iOS 16.4+) – karta to podpowiada.
  Na Androidzie (Chrome poza aplikacją z ekranu) karta podpowiada „⋮ → Dodaj do ekranu głównego / Zainstaluj aplikację” (`androidInBrowser`).
  W demo karta ukryta. Wysyłka zawsze w `ctx.waitUntil` – błąd powiadomienia nie psuje zapisu wiadomości.
  Wzorem strony fotograficznej (`functions/_push.js` tam, sprawdzone na iPhonie): bez nagłówka `Topic` (Apple: 400 BadWebPushTopic),
  „Wyślij próbne powiadomienie” (`{ test: true }` na `/api/tester/push` i `/api/panel/push`) pokazuje odpowiedź usługi push przy błędzie.
  Bez kółka bez końca (6.12.2026, tester z Samsungiem S24 Ultra): `enablePush` ma limit czasu na każdym etapie (zgoda 25 s, service worker 15 s
  – bez `serviceWorker.ready`, subskrypcja 30 s, zapis 20 s), karta pokazuje, na co czeka (`PushStep`), a błąd kończy się podpowiedzią
  (ciche pytanie o zgodę w Chrome – kłódka/dzwonek przy adresie; zablokowane – uprawnienia strony i aplikacji Chrome w Androidzie; nazwa błędu przeglądarki w nawiasie).
  Subskrypcja z innym kluczem VAPID jest wymieniana, nieudana rejestracja SW próbuje od nowa przy kolejnym dotknięciu.
  Diagnoza próbnego powiadomienia (7.12.2026, Samsung S24 z Samsung Internet – „Wysłane”, ale nic się nie pokazało): `sw.js` po `push`
  wysyła otwartym kartom wiadomość `nexo-push` (`shown`, `error`), karta czeka na nią 25 s (`waitForPush`) i mówi: dotarło ✓ / dotarło, ale
  przeglądarka nie pokazała / nie dotarło – z podpowiedzią (Android: Aplikacje → przeglądarka → Powiadomienia; Bateria → Limity użycia w tle).
  Samsung Internet rozpoznawany po `SamsungBrowser` (`samsungBrowser()`) – własna podpowiedź (menu ≡ → „Dodaj stronę do” → „Ekran startowy”, pewniej Chrome).
- **Hasło testera (29.11.2026):** wymagane przy zapisie (min. 6 znaków; PBKDF2 10 000 iteracji + sól + pieprz `CODE_PEPPER`,
  `testers.password_hash`). Imieniem i hasłem wejście do czatu na innym urządzeniu (`/api/tester/wejdz`, tabela `tester_sessions`,
  bez blokady po złych hasłach – zdjęta 4.12.2026 na prośbę właściciela); w czacie można ustawić/zmienić hasło.
  Po przypadkowym wylogowaniu (4.12.2026): nick bez wielkości liter i spacji (też Ł, Ś – porównanie w JS), spacja na końcu hasła przechodzi,
  osobne błędy `NEXO_TESTER_NICK_UNKNOWN` / `NEXO_TESTER_NO_PASSWORD` / `NEXO_TESTER_LOGIN`; „Wejdź kontem z aplikacji” na `/testy`
  (`POST /api/tester/z-konta` – konto z `profiles.tester_id`, bez hasła); w panelu przy testerze „Nowe hasło” (`/api/panel/testerzy/haslo`,
  8 znaków, pokazane raz); w czacie „Zmień hasło” i „Wyloguj” od 5.12.2026 pod ikoną ustawień w wyspie (okienko „Konto testera”,
  `Screen onSettings` → `HeaderPill`; wariant 1 z artefaktu „Nexo – gdzie schować „Zmień hasło” u testerów (1–5)”).
- **Wyłączenie strony (29.11.2026):** panel → karta „Strona” (ustawienie `strona` = `wylaczona` w `ustawienia`). Wtedy API odpowiada
  `NEXO_OFFLINE` (503) – działa tylko `/api/panel/...`, `/api/status`, `/api/rejestracja`, podpisane zdjęcia oraz zapisy do testów
  (`/api/testy`, `/api/tester/...`, zgłoszenia). Ekrany `/admin`, `/testy`, `/menu/feedback`, `/legal` działają (`OFFLINE_OPEN`), reszta aplikacji
  pokazuje ekran „Do zobaczenia!” (daty: testerzy 1.01.2027, premiera 1.04.2027 – `LAUNCH_DATES`) z animowanym neonowym logo
  „nexo / bye!” (3.12.2026: kafelki n e x o z literami na środku, świetlisty łuk na orbicie z rozbłyskiem, serduszka, „bye!” pisane neonem, pętla 9 s – `NeonByeLogo`, SVG + CSS na webie;
  w aplikacji natywnej dawne `NexoByeLogo`) na ciemnym tle jak w podglądzie (bordowa poświata za logo, dalej czerń – bez `GlowBackground`) (`OfflineScreen`), co minutę sprawdzają, czy wrócić.
- **Odkrywaj – informacje pod zdjęciem (30.11.2026; od 12.12.2026 jedno przesunięcie – punkt 5 niżej):** przesunięcie palcem w górę
  od razu: od dołu wjeżdża rozmyta warstwa ze zdjęciem (`BlurSheet`, płynne przejście bez ostrej krawędzi) z sekcją `CardInfo` (styl 1 „Szkło”: o mnie, dlaczego pasujecie, wspólne). Przy każdej osobie od nowa;
  w dół (na zdjęciu albo na górnym brzegu warstwy) lub „Wróć do zdjęcia” wraca. Koniec przesunięcia nie działa jak dotknięcie karty (`ignoreTap` w `SwipeCard`).
  **Od 13.12.2026 (z nagrań właściciela):** dotknięcie środka karty nie otwiera już profilu (lewa / prawa strona dalej przełącza zdjęcia); warstwa z informacjami idzie za palcem
  przez cały ekran (`travel` = 85% wysokości, w górę do samej wyspy – `headerSpace`), puszczona w połowie domyka się według odległości i prędkości; przesunięcie zaczęte poniżej
  górnej krawędzi przycisków Nie / Tak (`swipeFloor` – pasek zakładek, gest „do domu” iPhone'a) nic nie otwiera. Podpowiedź (wybór właściciela – wariant 1 z artefaktu „Nexo – linia „przesuń w górę” (1–5)”): tuż nad przyciskami uchwyt jak w arkuszach iOS – krótka biała kreska z napisem „o mnie” (`SwipeHandle`, `HANDLE_H`); dawny dopisek „⌃ Przesuń w górę – o mnie i co Was łączy” pod opisem usunięty.
- **Decyzja „Nie” / „Tak” (30.11.2026):** `ActionBar` – projekt 18 (okrągłe szklane przyciski ✕ czerwone, ♥ różowe, mały biały podpis) + neonowa ramka z 17
  (świecący obrys w kolorze ikony). Od 3.12.2026 (wybór właściciela ze zrzutu): neutralne szare szklane kółka bez neonu i bez podpisów
  (nazwy w etykietach dostępności), grube białe ✕, pełne serce `#FF6BB5` (`YES_PINK`), mniejszy „Cofnij” z szarą ikoną, gdy nie ma czego cofnąć
  (szkło: `GlassFill` blur 22, saturate 160%). Pośrodku mniejszy „Cofnij”: cofa tylko ostatnią decyzję i tylko bez dopasowania
  (`POST /api/cofnij` – usuwa decyzję, propozycja wraca do `pending`; błędy `NEXO_UNDO_NONE` / `NEXO_UNDO_MATCHED`).
- **Profil osoby (30.11.2026, projekt 4):** `src/app/similarity/[userId].tsx` (z czatu „Profil: …” i po dotknięciu karty) – jedno zdjęcie
  na cały ekran, niżej `BlurSheet` (wspólny z Odkrywaj, `src/components/BlurSheet.tsx`), szklane karty: o mnie, dlaczego pasujecie, wspólne.
  U góry zwykła pigułka „Profil” z kółkiem znajomości typu.
- **Bez „Podobieństwa” (7.12.2026, prośba właściciela):** ekran `/results` usunięty z menu „Ty”, z wyspy i z nawigacji – procent widać w profilu osoby,
  w rozmowie i na liście Czatów przy każdej osobie („69% dopasowania” obok licznika nieprzeczytanych; Szymon – procent liczony w `preview.ts` / demo).
  Stary adres `/results` przekierowuje do Czatów.
- **„Znaleźliśmy się” (30.11.2026):** jedna osoba proponuje przejście na Instagram / Messengera / inną aplikację (`matches.found_app`),
  druga potwierdza (`found_confirmed_at`). Konta zostają, kontaktami para wymienia się w czacie. Wcześniej funkcja usuwała oba konta.
- **Profil podglądowy (30.11.2026):** „Szymon” (t-m09, zdjęcia za zgodą w `assets/people/szymon`, lista w `src/components/faces.ts`)
  jest też na prawdziwej stronie (od 12.12.2026 do wyłączenia w panelu) – `src/lib/api/preview.ts` (`withPreview`) dokłada go do Odkrywaj (po decyzji wraca) i jako stałą rozmowę
  w Czatach. „Tak” dla niego (też w demo) daje dopasowanie z animacją „¡Es un match!” i prowadzi do tej rozmowy (3.12.2026). Nie ma go w bazie: decyzje i wiadomości z nim zostają w pamięci urządzenia; „Zablokuj”/zgłoszenie ukrywa go na tym urządzeniu.
- **„Dopasowanie” (4.12.2026, zastąpiło „Química” z 3.12.2026, a wcześniej „iskra”):** obopólne „tak” i procent to „dopasowanie”
  („43% dopasowania”, „Tak – jest dopasowanie”, „między Wami już jest dopasowanie”, powiadomienie „Nowe dopasowanie! ✨”).
  Po hiszpańsku: procent = „compatibilidad”, para = „match” („Sí, hay match”). Nazwy wewnętrzne (`/api/iskry`, `iskry` w statystykach, komentarze) bez zmian.
- **„¡Es un match!” (3.12.2026, wariant I „Puls”, zastąpił O „Kropla z wyspy”):** po obopólnym „tak” w Odkrywaj i Oczekujących (`celebrateMatch` w `src/lib/celebrate.ts`)
  nad całą aplikacją (`MatchCelebrationHost` w `_layout.tsx`): ekran pod spodem się rozmywa (web: CSS `backdrop-filter` z transition – nie pod
  rodzicem z animowaną przezroczystością, bo Chrome wtedy nie rozmywa), wyspa u góry rozbłyska różową ramką i pokazuje „¡Es un match!” (pozycję podaje `HeaderPill`
  przez `registerIsland`), kółko z procentem obok niej rozbłyska różowym pierścieniem, wypada z niego serce i łukiem spada do prawego brzegu,
  stamtąd przez ekran biegnie linia pulsu (EKG) – na jej skoku pośrodku dwa zdjęcia z bijącym sercem, napis „¡Es un match!” (czcionka Pacifico),
  potem „Napisz pierwszą wiadomość” (`openChat`) / „Odkrywaj dalej”. Animacje RN `Animated` (linia pulsu – szerokość, bez sterownika natywnego);
  przy „Ogranicz ruch” bez animacji. Propozycje A–L do wyboru były w artefakcie „Nexo – „¡Es un match!” z kółka (A–L)”.
  **W każdym kształcie baniek (13.12.2026, z nagrania właściciela – rozbłyskiwało zawsze jedno kółko):** `HeaderPill` zgłasza w `registerIsland` też kształt baniek obok
  (`CelebrateBubbles`: kula / prostokąt, 1 lub 2; domyślna kula z ✓ = 2 kule), a `MatchCelebration` rysuje dokładnie je: kula – różowy pierścień (serce z jej środka),
  2 kule – Twoje zdjęcie i drugiej osoby (serce ze szczeliny), prostokąt – serduszko i „match!” (serce z serduszka), 2 w prostokącie – dwa zdjęcia z serduszkiem pośrodku.
  Test w przeglądarce: `tests/e2e/match.e2e.ts` (wszystkie kształty, „Tak” dla Szymona; zrzuty z `E2E_SHOTS`), wizualizacja: artefakt „Nexo – „¡Es un match!” w każdej opcji baniek”.
  Na skoku pulsu telefon krótko wibruje (`expo-haptics`, „sukces”; w przeglądarce `navigator.vibrate`, Safari na iPhonie nie wibruje).
- **Rozmowa i bezpieczeństwo (8.12.2026, punkty 2.1–2.3, 3.1–3.3 i 4.3 z listy propozycji właściciela):**
  - **Pytanie dnia** (`shared/pairQuestions.ts`, 20 pytań po 4 odpowiedzi, `pairQuestionIndex(matchId, dzień w Polsce)` – każda para inna kolejność):
    pigułka „💬 Pytanie dnia” nad polem wiadomości → okienko (`src/components/chat/PairQuestion.tsx`); odpowiedź drugiej osoby dopiero po własnej,
    bez zmiany odpowiedzi (`GET/POST /api/pytanie-dnia`, tabela `pair_answers`), „Napisz o tym” wpisuje tekst do pola; push do drugiej osoby.
  - **Cicha rozmowa:** po `QUIET_DAYS` (2) bez wiadomości `/api/iskry` zwraca `quiet` (`waiting` – druga osoba czeka na Ciebie, `silent` – nikt nie napisał);
    Czaty: „{name} czeka na Twoją odpowiedź”, w rozmowie karta z 2 podpowiedziami (`icebreakers`). `sweep` wysyła jedno przypomnienie na ciszę
    (`matches.nudged_at`, do `QUIET_MAX_DAYS` = 14).
  - **Reakcje** (❤️ 😂 😮 😢 👍 🔥, jedna na osobę, `message_reactions`, `POST /api/reakcja`): dotknięcie wiadomości = pasek reakcji, pigułki pod dymkiem.
    Lista wiadomości odświeża się co 15 s (reakcje drugiej osoby). **Głosówki** (tylko web, `src/lib/voice.ts` – MediaRecorder; WebM/Ogg/MP4, do 2 min i 2 MB):
    🎤 zamiast „Wyślij” przy pustym polu, `POST /api/wiadomosci/glos?match=&ms=` → R2 `a/<para>/…`, `messages.kind = 'voice'`, `audio_key`, `audio_ms`;
    odtwarzanie przez podpisany adres `/api/zgloszenie-zdjecie` (prefiks `a/`). Usunięcie konta usuwa nagrania, reakcje, pytania i plany pary.
  - **Ostrzeżenie przed oszustwem** (`shared/scam.ts`, `scamWarning`: konto/karta/IBAN > pieniądze/BLIK/krypto/Bizum > link): wiadomość dochodzi, `messages.warn`,
    pod nią u odbiorcy żółta ramka (`ScamNotice`) z „Coś tu nie gra? Zgłoś”. Nie zawiesza konta (od tego `detectAbuse`).
  - **„Idę na randkę”** (wyspa w czacie → `DateSheet` w `src/components/chat/DatePlan.tsx`): miejsce, Dziś/Jutro/Pojutrze, godzina → `POST /api/randka`
    (`date_plans`, widzi tylko autor) i od razu systemowe „Udostępnij” (`src/lib/share.ts`, bez niego – schowek). `DATE_CHECK_HOURS` (3) po spotkaniu
    karta „Jak poszło spotkanie?” w rozmowie i na górze Czatów + jeden push; „Potrzebuję pomocy” (`/api/randka/odpowiedz`) → okienko z 112 i „Zgłoś”, powiadomienie panelu.
    **Randka w wyspie (11.12.2026, styl 4 z artefaktu „Nexo – randka w wyspie, pytanie dnia pod wyspą (A–E)”):** w czacie z umówioną randką obok wyspy
    szklana bańka (jak ‹ i zdjęcie, od 11.12.2026 bez różowego tła) z dniem i godziną („PT / 18:30”, „DZIŚ”, po spotkaniu „?” – `dateBadge`); jej dotknięcie otwiera samą kartę randki (`MenuIsland dateOnly`: wyspa rośnie
    od pigułki w prawo, bańka wtapia się w nią, ‹ zostaje i zamyka; przyciski jeden pod drugim – `DateIslandCard`: „Zmień”, „Wyślij znajomej osobie”, „Odwołaj”;
    po spotkaniu „Wszystko OK” / „Potrzebuję pomocy”). Dotknięcie pigułki otwiera zwykłą wyspę rozmowy – ta sama karta stoi tam na samej górze.
    `Screen islandDate` → `HeaderPill date` (`IslandDate`); z bańką pigułka bez kółka z licznikiem i z mniejszym logo. Karty randki na początku rozmowy już nie ma,
    akcja „Idę na randkę” w wyspie tylko bez planu. „Pytanie dnia” i „Pomysł na randkę” stoją tuż pod wyspą (`Screen underIsland`, szkło z rozmyciem, krótkie napisy),
    a nie nad polem wiadomości.
    Bez przeskoków warstw (11.12.2026, z nagrania właściciela): pod wyspą i pigułkami osłona w kolorze tła (`TOP_SCRIM` w `ui.tsx`, gaśnie `SCRIM_FADE` px niżej) –
    rozmowa chowa się pod nią, zamiast prześwitywać. Okienka rozmowy (Pytanie dnia, Pomysły, Idę na randkę, Pożegnanie, Zgłoś, Znaleźliśmy się, Pomoc) to `SheetModal`:
    przyciemnienie gaśnie osobno, karta wjeżdża od dołu samym ruchem – bez `Modal animationType="fade"`, który na webie wyłączał rozmycie szkła na czas przenikania.
    **Krótsza wyspa w czacie (11.12.2026, styl 2 „Siatka kafelków” z artefaktu „Nexo – krótsza wyspa w czacie (1–5)”):** zamiast dużego koła z licznikiem
    małe pigułki „14 wiadomości” i „63% dopasowania” (`IslandChip`, procent z `IslandPerson.score`), akcje jako kafelki 3 × 2 z ikoną i krótką nazwą
    (`IslandAction.short`, `danger` – czerwone „Zgłoś”; ostatni rząd wyśrodkowany), na dole dwa małe linki „Wszystkie czaty” i „Zgłoś błąd”. Wyspa ok. 375 px zamiast ~800.
    Z bańką randki w nagłówku wyspy nie ma kółka z licznikiem (migało przy otwieraniu).
    **Krótsza wyspa menu (11.12.2026, „Ta wyspa też po co taka długa?”):** poza czatem otwarta wyspa ma u góry wiersz na żywo, „Twój typ · X% poznany” w dwóch linijkach
    (dotknięcie – „Twój gust”), kafelki (od 13.12.2026 własne – „Własna wyspa”; domyślnie Odkrywaj, Oczekujące z licznikiem, Twój gust, Ustawienia; bieżący podświetlony), „Zgłoś błąd” i „Edytuj wyspę”.
  - **Zachęta do weryfikacji** w Odkrywaj (`VerifyNudge`): pigułka pod wyspą dla osób bez ✓ i bez selfie w kolejce, ✕ chowa na 3 dni.
    Tekst „Zweryfikowanym profilom łatwiej zaufać” (nie obiecujemy więcej dopasowań – algorytm ich nie premiuje).
  - **„Mój typ według Nexo”** (zakładka „Ty”, tylko web): `src/lib/typeGraphic.ts` rysuje PNG 1080 × 1920 (tło, procent, cechy z `describeType`, zainteresowania;
    bez płci i tego, kogo ktoś szuka) → `shareImage` (udostępnienie pliku, inaczej pobranie). Demo i Szymon: `src/lib/api/local.ts` (stan na urządzeniu).
- **Osiem nowości (10.12.2026, prośba właściciela „Zrób 1–8”):**
  1. **Błędy z telefonów:** `src/lib/errorReport.ts` (w `_layout.tsx`, więc też `/testy` i `/admin`) – `window.onerror` / `unhandledrejection`
     (w aplikacji natywnej `ErrorUtils`) → `POST /api/blad` (bez logowania, 30 na godzinę z IP, ten sam błąd z ekranu raz na sesję, najwyżej 10;
     pomijane błędy sieci i `NEXO_*`): komunikat, ekran, krótko urządzenie (`shortDevice`), wersja. Tabela `client_errors` (30 dni, sprząta `sweep`);
     błędy 500 serwera zapisują się tam same (rodzaj `server`). Panel: kafelek „Błędy z telefonów” – grupy po treści i ekranie (`/api/panel/bledy`), „Usuń” / „Wyczyść wszystkie” (`…/bledy/wyczysc`).
  2. **Lejek** w panelu (`FunnelCard`, `/api/panel/lejek`): konto → wiek i zgody → profil → quiz → koniec rejestracji → decyzja → dopasowanie → wiadomość, z % i ubytkiem; aktywni 7 dni i na przerwie.
  3. **„Zgłoś błąd” z wyspy:** wiersz w otwartej wyspie (`bugRow` w `HeaderPill`, ikona `bug`) → `/menu/feedback?ekran=&czas=`; opis dostaje dopisek `[ekran: … · HH:MM]`.
  4. **„Pobierz moje dane”** (Ustawienia → „Twoje dane”, RODO art. 15 i 20): `GET /api/moje-dane` – JSON z polskimi kluczami (konto z odszyfrowaną płcią,
     quiz, gust, zgody, decyzje z imionami, z rozmów tylko własne wiadomości / odpowiedzi / plany, zgłoszenia); web – plik `nexo-moje-dane.json` (`saveTextFile`), aplikacja – „Udostępnij”.
  5. **Pytania w profilu:** `shared/profilePrompts.ts` (12 pytań bez form zależnych od płci, do 3 odpowiedzi po 150 znaków, `cleanPrompts`), `profiles.prompts` (JSON),
     `POST /api/pytania-profilu` (wulgaryzmy → `NEXO_INVALID_PROMPT`). Ty → „Pytania w profilu” (`/menu/pytania`); na karcie: `PromptCards` w `CardInfo` i w profilu osoby.
     Szymon (prawdziwa osoba) nie ma zmyślonych odpowiedzi.
  6. **„Przeczytane” i „pisze…”:** `POST /api/pisze` (najwyżej co 3 s przy pisaniu, `matches.typing_a/_b`, ważne `TYPING_MS` = 6 s, wysłanie wiadomości kończy),
     `GET /api/rozmowa-stan` (`readUpTo` – wskaźnik przeczytania drugiej osoby, `typing`); rozmowa odpytuje co 3 s (i chwilę po nowej wiadomości):
     „Przeczytane” pod moją ostatnią przeczytaną, dymek z kropkami „{imię} pisze…”. Demo i Szymon odpowiadają po 3 s, do tego czasu „pisze…”.
  7. **Przerwa** (Ustawienia, `POST /api/przerwa`, `profiles.on_break`): bez Odkrywaj i nowych propozycji (`candidatesFor`, `suggestionCards`, `topUp`), nikt nowy jej nie dostaje;
     rozmowy działają. W Odkrywaj i Oczekujących `BreakBanner` z „Wracam”.
  8. **Podsumowanie tygodnia:** `sweep` w niedzielę od 18:00 (Polska) raz na 6 dni (`profile_private.last_weekly_push_at`) – push „Twój tydzień w Nexo”
     (`weeklyText`: czekający w Oczekujących, nowe dopasowania, % poznania typu; po hiszpańsku też), bez osób na przerwie i bez pustych podsumowań.
     Push idzie na tokeny aplikacji natywnej (Expo) i od 12.12.2026 też przez Web Push w wersji webowej.
- **Sześć „wyjątkowych” funkcji (10.12.2026, prośba właściciela „Zrób opcję 1,2,3,4,5,7” – 6. „Oczami przyjaciela” i 8. „Głos przed zdjęciem” nie):**
  1. **Zakończ z szacunkiem** (zamiast ghostingu): wyspa w czacie / link w karcie ciszy → `GoodbyeSheet` (`src/components/chat/Goodbye.tsx`) – 3 gotowe pożegnania
     (`shared/goodbye.ts`, `GOODBYES`, wysyłane przetłumaczone na język autora) albo własne do `GOODBYE_LEN` (300, wulgaryzmy → `NEXO_INVALID_MESSAGE`).
     `POST /api/zakoncz-rozmowe` – wiadomość `kind = 'goodbye'` (dymek z przerywaną ramką „🤝 Pożegnanie”), `matches.ended_by/ended_at`, pisanie zablokowane u obojga
     (`NEXO_CHAT_CLOSED`), push. `/api/iskry` zwraca `ended`, w Czatach „Zakończona z szacunkiem 🤝”; w rozmowie zamiast pola `EndedCard` z „Usuń z listy czatów”
     (`POST /api/schowaj-rozmowe` – `matches.hidden_a/_b`, chowa tylko u siebie). Szymon: „Usuń z listy” zaczyna rozmowę od nowa.
     Znaczek „🤝 Nie znika bez słowa” (`RespectBadge`, karta `respectful` – `respectfulOf`): pisał(a) w ≥ 2 rozmowach i nie zostawił(a) wiadomości bez odpowiedzi dłużej niż `GHOST_DAYS` (7).
  2. **Pierwsza randka od Nexo:** pigułka „Pomysł na randkę” nad polem (od 6 wiadomości, bez planu randki) i akcja w wyspie → `DateIdeasSheet` (`src/components/chat/DateIdeas.tsx`):
     3 pomysły z `shared/dateIdeas.ts` (wspólne zainteresowania, potem kształt z quizu, potem ogólne; zawsze miejsca publiczne). „Zaproponuj” wpisuje tekst do pola,
     „Umówione” otwiera „Idę na randkę” z podpowiedzianym miejscem (`DateSheet initialPlace`).
  3. **Wyspa na żywo:** `GET /api/na-zywo` (ktoś pisze – `TYPING_MS`, randka z `date_plans` do 7 dni przed / pytanie po, liczba Oczekujących), `src/lib/liveIsland.ts`
     odpytuje co 8 s przy widocznej stronie (randka dalej niż jutro – z dniem tygodnia: „Randka · pt 19:00”). W czacie otwarta wyspa ma na górze randkę z tą osobą (`chatDateItem`);
     Szymon (randka na urządzeniu) pokazuje się też, gdy `/api/na-zywo` nie odpowie. Zamknięta pigułka na ekranach głównych (bez `person`, `onBack`, `large`) zamiast nazwy ekranu pokazuje pulsującą kropkę
     i krótki tekst (`short`: „Szymon pisze…”, „Randka · 19:00”, „Jak poszło?”, „Nowe: +2”), otwarta – wiersz na górze z pełnym tekstem, który prowadzi do rozmowy / Oczekujących.
     Kolejność: pisze > pytanie po randce > randka > nowe w Oczekujących (nowe = ponad liczbę widzianą na ekranie Oczekujących, `nexo-oczekujace-widziane`).
  4. **Mapa podobieństwa** (`SimilarityMap`, w `CardInfo` i profilu osoby): sześciokąt 6 wymiarów (`shared/matching/shape.ts`, `SHAPE_LABELS`) – ona/on wypełniony różem,
     Ty przerywaną linią; wartości zaokrąglone do ćwiartek (nie zdradzają dokładnych odpowiedzi z quizu). Karta ma `shape: { me, them }`.
  5. **Druga szansa:** `GET /api/druga-szansa` – raz na `SECOND_CHANCE_DAYS` (30) jedna osoba z moim „nie” starszym niż 3 dni i dopasowaniem ≥ 80, która mnie nie odrzuciła,
     aktywna, bez przerwy i blokady (`profile_private.second_chance_at/_id`; ta sama karta do odpowiedzi). `POST` z `approve` zdejmuje „nie” i robi zwykłe „tak” (`applyDecision`),
     `reject` zostawia. Karta `SecondChanceCard` na górze Oczekujących („Podobnie podchodzicie do …” z dwóch najwyższych wymiarów). W demo bez osób do pokazania (jest tylko Szymon).
  6. **Twój typ się zmienia:** `/api/ja` zapisuje pierwszy stan typu w miesiącu (`type_snapshots`, miesiąc w Polsce) i zwraca `typePrev` – ostatni z wcześniejszego miesiąca.
     `typeShift` (`shared/matching/typeShift.ts`, zmiana wymiaru ≥ 0,12 → „Coraz częściej wybierasz osoby …”, nowe zainteresowania, wzrost znajomości typu) → karta `TypeChangeCard` na „Ty”.
     Demo: zapisy w `nexo-demo-typ-miesiace`.
- **Własna wyspa (13.12.2026, prośba właściciela „Zrób 6” – wariant 6 z artefaktu „Nexo – własna wyspa (1–5)”: wygląd 5 „Przeciągnij z szuflady”,
  wybór zamkniętej pigułki z 3, otwarta wyspa jak w 2):** w otwartej wyspie (ekrany główne) link „Edytuj wyspę” → `IslandEditor` (`src/components/IslandEditor.tsx`):
  u góry wyspa w trybie edycji (kafelki trzęsą się jak na iPhonie, „−” chowa, świecące „Upuść tutaj”), na dole szuflada: rząd „Zamknięta wyspa pokazuje”
  (Na żywo / Nazwa ekranu / Oczekujące / Ostatnia rozmowa / Randka / Twój typ) i pozostałe funkcje z „+”; przytrzymanie (220 ms) i przeciągnięcie kafelka z szuflady
  na wyspę dodaje, z wyspy w dół – chowa (`usePanGesture activateAfterLongPress`). „Gotowe” zapisuje, tło zamyka bez zmian. Do `ISLAND_MAX` (8) kafelków z `ISLAND_TILES`
  (`shared/island.ts`, `cleanIsland`; opisy i adresy – `TILE_DEFS` w `src/lib/island.ts`). Bez kafelków „Zgłoś błąd”, „Weryfikacja” i „Zdjęcia” i bez bańki „Weryfikacja”
  (13.12.2026, prośba właściciela – zgłoszenie błędu jest zawsze jako link w otwartej wyspie; zapisane wcześniej odpadają w `cleanIsland`).
  Zapis na koncie: `profiles.island` (JSON), `POST /api/wyspa`, `/api/ja` zwraca `island` (domyślnie dawne 4 kafelki i `live`); `saveIsland` zmienia od razu, zapis w tle.
  Zamknięta pigułka: `pillItem` w `liveIsland.ts` (`live` – jak dotąd; `pending` – „Oczekujące: N”; `chat` – imię z ostatniej rozmowy i licznik; `date`; `type` – „Twój typ · X%”;
  bez danych – nazwa ekranu), pulsująca kropka tylko przy rzeczach na żywo (`pillDot`). Otwarta wyspa: wiersz na żywo, „Twój typ”, wybrane kafelki, „Zgłoś błąd” i „Edytuj wyspę”.
  Test w przeglądarce: `tests/e2e/island.e2e.ts` (też przeciąganie). Demo – w pamięci (`me.island`).
  **Edytor czytelniej (13.12.2026, prośba właściciela „Opcja 4 i 5 … połącz je razem” z artefaktu „Nexo – edytor wyspy, 5 stylów (czytelniej)”):** u góry prawdziwa
  zamknięta wyspa w swoim miejscu (pigułka + bańki z danymi, przy 2 bańkach numerki 1 / 2, wybrane miejsce z różową obwódką), pod nią „↑ pigułka”, „↑ obok wyspy”
  i przycisk „Otwarta wyspa – kafelki (N)”; dotknięcie którejś części przełącza zakładkę w arkuszu na dole (styl 4). Arkusz: zakładki Pigułka (lista z opisem trybu) /
  Obok wyspy (przełączniki Kule–Prostokąt i 1–2, wiersze „Miejsce 1 / Miejsce 2” z tym samym numerem, rozwijane na miejscu; funkcja z drugiego miejsca zamienia się
  miejscami, po wyborze zaznaczenie przechodzi na miejsce 2) / Kafelki (dawne trzęsące się kafelki, „Upuść tutaj”, „Do dodania” z „+” i przeciąganiem) – styl 5.
  `HeaderPill` podaje edytorowi `data` (bańki) i `pillText` (napis pigułki w danym trybie).
  **Bańki obok pigułki (13.12.2026, prośba właściciela „Wprowadź opcję 6” z artefaktu „Nexo – kółka obok wyspy (1–5)”):** w szufladzie edytora rząd „Obok wyspy” –
  kształt (1 kula / 1 prostokąt / 2 kule / „2 w prostokącie” – zamiast „2 prostokątów”, usuniętych tego samego dnia na prośbę właściciela) i funkcje (`BUBBLE_KEYS`: Twój typ, Oczekujące, Nowe wiadomości, Randka, Odliczanie do testów / premiery);
  przy jednej bańce dotknięcie zamienia funkcję, przy dwóch nowa wypiera starszą (numerki 1 i 2). `IslandPrefs.bubbles` (`{ shape: 'ball' | 'capsule', items }`, `cleanBubbles`,
  domyślnie jedna kula „Twój typ” – stare kółko z lotem pierścienia do wyspy). Rysuje `src/components/IslandBubbles.tsx` (`BubbleView`, szerokości `bubbleWidth`: kula 56, prostokąt 120 (jak dwie kule) – zawsze jeden: z jedną funkcją obrazek, wartość i podpis, z dwiema – dwie połówki jak kule pod jednym szkłem z kreską (`BubbleGroup`); przy kilku bańkach pigułka ciaśniejsza jak z ‹). Tylko ekrany główne – w czacie, profilu z ✓ i na dużej wyspie jak dotąd.
  Dotknięcie bańki otwiera wyspę (kopia baniek gaśnie, gdy pigułka się z nimi zlewa – `ownGlass`).
  **Wszędzie poza czatem (13.12.2026, prośba właściciela „Tak jak ktoś dostosuje tak ma być cały czas, jedynym wyjątkiem jest czat”):** własne bańki i treść zamkniętej pigułki
  także na „Ty”, w profilu osoby (obok ‹) i w menu; z własnymi bańkami bez dawnej bańki ✓ (`showCheck`) i bez nazwy ekranu przy ‹, gdy brak miejsca. Domyślne ustawienie
  (jedna kula „Twój typ”) zachowuje się jak dawniej. Wyjście z czatu ‹ przechodzi płynnie w ten układ (`exitBubbles`: bańka ze zdjęciem rozszerza się do szerokości baniek,
  zdjęcie gaśnie, bańki się pojawiają, logo od razu w docelowym rozmiarze). Przy otwieraniu wyspy zawartość baniek leci do prawej części nagłówka wyspy (`ownContent`, skala `OWN_HEAD_SCALE`),
  a szkło baniek gaśnie w miejscu, gdy pigułka na nie nachodzi (`ownGlass` – sama kopia szkła bez treści, `BubbleGroup content={false}`; od 13.12.2026 z nagrań właściciela:
  wcześniej kopia niosła też treść i była przesuwana / rozciągana, więc przy zamykaniu napisy się dublowały, a przy 2 kulach zostawały „duchy” obrysów).
- **Nexo na laptopie (15.12.2026, opcja C z artefaktu „Nexo – na laptopie, wyspa obok ekranu”, strona „Dock + okna”, tablica C):**
  pierwsza wersja z 14.12.2026 (okna z aplikacją w ramce) usunięta na prośbę właściciela („to miała być opcja C”) i zrobiona od nowa wiernie według tablicy.
  W przeglądarce od `DESKTOP_MIN_W` (1100) × `DESKTOP_MIN_H` (700) px (`useDesktop` w `src/lib/desktop.ts`), tylko w układzie zakładek `(main)`:
  na zakładkach głównych (`DESKTOP_MAIN`) zamiast wyspy pigułka ✎ u góry (`DeskPill` w `src/components/desktop/DeskChrome.tsx` – do 3 z: Twój typ, Na żywo, Oczekujące,
  Nowe wiadomości, Randka, Odliczanie; panel „Twoja pigułka” z numerkami, `localStorage` `nexo-pigulka`), zamiast paska zakładek dock 92 px (`DeskDock`: logo z „na żywo”,
  Odkrywaj, Oczekujące / Czaty / Twój gust – otwierają i chowają okna Oczekujące / Rozmowa / Teraz, kropka = otwarte, Ustawienia). Okna (`DeskWindow`: szkło z wypełnieniem
  `rgba(36,12,24,.62)`, pasek 44 px z kropkami i „–”, przeciąganie, przyciąganie do 24 px, położenie w `nexo-okna`) w `DeskWindows.tsx`: „Wyspa · Teraz” (316 × 700 przy prawej:
  Twój typ, na żywo, rozmowy), „Rozmowa” (400 × 480 po lewej: nagłówek z osobą i randką, dymki, „Przeczytane”, „pisze…”, pole – prawdziwe `listMessages` / `sendMessage`,
  odświeżanie co 4 s, otwarte = przeczytane), „Oczekujące” (400 × 300, dwie osoby z „Nie” / „Tak” – `decide`, przy dopasowaniu `celebrateMatch`). Odkrywaj na laptopie:
  karta 400 × 560 z cieniem, pod nią `ActionBar` (`SwipeCard pageLeft` – dotknięcia lewej / prawej strony). Telefon i wąskie okno – bez zmian.
- **Kilka zdjęć w profilu (11.12.2026, prośba właściciela):** do `PROFILE_PHOTOS` (6). Główne zostaje w `profiles.photo_key` (lista czatów, wyspa, weryfikacja selfie),
  dodatkowe w `profiles.photo_keys` (JSON, R2 `p/<konto>/…`). `POST /api/zdjecia` (JPEG jak `/api/zdjecie`, na koniec; bez zdjęć – zostaje głównym; pełne – `NEXO_PROFILE_PHOTOS_FULL`),
  `POST /api/zdjecia/zmien {index, action: 'remove' | 'main'}` (0 = główne; usunięte głównego – następne zostaje głównym). Zmiana głównego zdejmuje znaczek „Zweryfikowane”.
  `/api/ja` i karty zwracają `photos` (podpisane adresy, tylko przy ≥ 2). Ty → „Twoje zdjęcia” (`/menu/zdjecia`: siatka 3 × 2, „Główne”, „+ Dodaj”, dotknięcie – „Ustaw jako główne” / „Usuń zdjęcie”).
  Na karcie w Odkrywaj (`SwipeCard photos`) i w profilu osoby (też galeria Szymona) dotknięcie prawej / lewej strony zdjęcia przełącza, u góry paski `Segments`.
  „Edytuj profil” nadal zmienia tylko główne. Usunięcie konta i „usuń wszystkie konta” usuwają też dodatkowe pliki. Demo: `me.photos` w pamięci urządzenia.
- **Podpowiedzi pierwszej wiadomości (4.12.2026):** w pustej rozmowie 3 propozycje do dotknięcia (wpisują tekst do pola, nie wysyłają) –
  `src/lib/icebreakers.ts`: wspólne zainteresowanie (pytania do wybranych tagów albo ogólne z nazwą), to samo miasto, humor / rozmowa ≥ 75
  z quizu, opis, potem ogólne. Zestaw stały dla rozmowy (ziarno z `matchId`), teksty bez form zależnych od płci.
- **Weryfikacja selfie (4.12.2026):** Ty → „Weryfikacja zdjęcia” (`/menu/weryfikacja`): selfie przednim aparatem z gestem ✌️ → `POST /api/weryfikacja`
  (JPEG, R2 `v/<konto>/…`, tabela `verifications`) → panel, zakładka „Weryfikacja zdjęć” (selfie obok zdjęcia profilu, `/api/panel/weryfikacje`):
  „Potwierdź” = `profiles.verified`; „Odrzuć” = można wysłać nowe. Znaczek (4.12.2026, projekt N z artefaktu „Nexo – znaczek „Zweryfikowane” przy profilu”):
  zielona pigułka „✓ Zweryfikowane” (`VerifiedBadge`, `VERIFIED_GREEN`) – na „Ty” pod imieniem, na karcie Odkrywaj nad miastem (obok „Profil przykładowy”),
  w profilu osoby obok imienia, na liście czatów i w rozmowie (mniejsza; `/api/iskry` zwraca `verified`).
  W profilu osoby (4.12.2026, projekt V bez strzałek) w prawym górnym rogu dwa małe koła obok siebie: procent („Twój typ”)
  i zielone kółko z ✓ (`VerifiedRing` w osobnej bańce; tak samo na zakładce „Ty” przy własnym zweryfikowanym zdjęciu; `Screen verified` → `HeaderPill`, pigułka odpowiednio węższa).
  Wejście na taki ekran (4.12.2026, styl B z efektem E z artefaktu „Nexo – animacje wyspy i kółka weryfikacji (A–E)”): ✓ czeka schowane pod kółkiem %,
  pigułka się zwęża i % odjeżdża w lewo, odsłaniając je (reanimated, `REVEAL_DELAY`/`REVEAL_MS`), potem rysuje się zielony pierścień i ptaszek
  (`VerifiedRing drawDelay`; przy „Ogranicz ruch” od razu cały).
  Wyjście z takiego ekranu (6.12.2026, z nagrania właściciela): ta sama animacja w drugą stronę – % wraca i zakrywa ✓, pigułka się rozszerza
  (`HIDE_MS`; od drugiego nagrania najpierw ✓ i zielony okrąg cofają się jak rysowanie od końca – `VerifiedRing erase`, `ERASE_MS`), dopiero potem zmiana ekranu (`setLeaveAnimation` / `leaveThen` w `src/lib/nav.ts`; używają `goTo`, `backOr` i pasek zakładek).
  W czacie ze zweryfikowaną osobą (7.12.2026): wokół jej zdjęcia w bańce przy wyspie zielony okrąg (`VerifiedRing ringOnly`, zdjęcie zostaje) –
  rysuje się przy wejściu (`REVEAL_DELAY`), cofa przed wyjściem (`erase`, przez `setLeaveAnimation`), w otwartej wyspie od razu cały (`IslandPerson.verified`).
  Selfie usuwane z R2 zaraz po decyzji (też przy usunięciu konta). Bez automatycznego rozpoznawania twarzy. Nowe zdjęcie profilu zdejmuje znaczek.
  Wymaga zdjęcia profilu (`NEXO_PHOTO_REQUIRED`). W demo selfie tylko w pamięci karty.
- **Nieprzeczytane (3.12.2026):** przy zakładce „Czaty” i przy rozmowie na liście różowy licznik (`src/lib/unread.ts`, „9+” powyżej 9)
  zamiast dawnej kropki. Serwer pamięta, do której wiadomości każda strona przeczytała rozmowę (`matches.read_a` / `read_b`, NULL = nie otwierała),
  `GET /api/iskry` zwraca `unread` (wiadomości drugiej osoby po przeczytanych; nowa, nieotwarta para = 1), otwarta rozmowa woła
  `POST /api/przeczytane`. Licznik odświeża się przy zmianie ekranu, co 30 s i po przeczytaniu.
- **Języki (3.12.2026): polski i hiszpański.** `src/i18n` – `t('polski tekst', { zmienne })` tłumaczy według słownika
  `src/i18n/es/*.ts` (kluczem jest polski tekst; brak tłumaczenia = polski), `pick({ pl, es })` do odmian, `useLang`/`setLang`.
  Język: zapisany wybór (`nexo-jezyk`), inaczej zawsze polski (od 6.12.2026 – wcześniej język urządzenia, es → hiszpański). Wybór w Ustawieniach („Język · Idioma”);
  na webie zmiana przeładowuje stronę. Stałe (płeć, quiz, zainteresowania, gust, powody, dokumenty) zostają po polsku w kodzie
  i są tłumaczone przy wyświetlaniu (`t(GENDER_LABELS[g])`, `t(tag)`); „Twój typ” (`describeSeeking`) ma osobną składnię hiszpańską.
  Nowy tekst w aplikacji = `t('…')` + wpis w słowniku – `tests/i18n.test.ts` sprawdza, że niczego nie brakuje.
  Po polsku zostają: panel `/admin` i zapisy `/testy` z czatem testerów. Powiadomienia push (4.12.2026) w języku osoby: aplikacja wysyła
  nagłówek `X-Nexo-Lang`, serwer zapisuje `profiles.lang` (przy `/api/ja` i `/api/powiadomienia`), teksty w `PUSH_ES` w `server/app.ts`.
- **Start z tła (7.12.2026, z nagrania właściciela – czarny ekran, samo tło, potem osobno wyspa, pasek i karta):** `prepare-pages.py` daje stronie
  tło `public/zachod-gwiazdy.jpg` (zamiast czerni, kolor `#2b0a1c` też w manifeście i `theme-color`) i ekrany startowe iPhone'a
  (`apple-touch-startup-image`, `assets/web/splash/` – obraz tła przycięty jak w `GlowBackground`; zmieniając tło, wygenerować je od nowa).
  Nad całą aplikacją `StartCurtain` (kopia tła, zastąpiła zasłonę na czas `/api/status`) gaśnie raz, gdy pierwszy ekran jest gotowy
  (`src/lib/startup.ts`: `Screen` → `screenShown`, Odkrywaj `holdStart` do danych i wczytania zdjęcia pierwszej karty, najwyżej 1,5 s; całość najpóźniej `START_MAX_MS`).
  Odkrywaj ma też własną zasłonę z tła przy czekaniu na karty (kółko dopiero po 0,9 s).
- **Szklana kula na starcie (14.12.2026, z nagrania właściciela – „Ma być to samo”, ciemne tło z artefaktu „Nexo – szklana kula na start”):** na webie `/`
  (niezalogowany) to `StartLens` (`src/components/StartLens.web.tsx`; natywnie `StartLens.tsx` = `null` i dawny start z „RANDKI” i logo). Własne ciemne tło
  (śliwka z bordową poświatą, `backdropCss` = `paintBackdrop` na płótnie – muszą być takie same, inaczej kula zabarwia tło), czcionka Instrument Serif
  (`@expo-google-fonts/instrument-serif`, wczytywana tylko tu). „Ktoś, kto ma podobnie, już tu jest.” i na dole duża, prawie przezroczysta kula; dotknięcie –
  kula spłaszcza się, dolny brzeg świeci niebiesko-fioletowo, napis gaśnie z rozmyciem; ciągnięta w górę maleje i niesie „Poznaj nexo.” (WebGL: środek ×1,4,
  przy brzegu obraz zawija się do środka, każdy kolor inaczej – tęczowe nawiasy, mocniej przy szybkim ruchu). Puszczona wyżej niż `RELEASE_AT` maleje do małej
  bańki, pojawia się napis, podpis, bańki z emotkami (`BUBS`, `SPOTS`) i przyciski (dawne „Zaczynamy”, „Mam już konto”, „Zapisz się do testów”, stopka);
  niżej wraca. Samo dotknięcie (i Enter na niewidocznym przycisku „Przeciągnij kulę w górę”) odtwarza ruch. Raz odsłonięta – w tej karcie od razu stan końcowy
  (`sessionStorage` `nexo-start-kula`), tak samo przy „Ogranicz ruch” i bez WebGL. Test e2e dotyka kuli przed „Zaczynamy”.
- **Start bez migania (6.12.2026, z nagrań właściciela):** `/` przy wczytywaniu sesji i przekierowaniu zalogowanego pokazuje samo tło (nie „Zaczynamy / Mam już konto”),
  `/testy` – dopóki nie wiadomo, czy telefon ma zapis (`chat === undefined`), pusty ekran zamiast formularza. Stopka na `/testy` i w panelu po polsku (`Footer polish`).
- Logowanie: osobisty kod konta `NEXO-XXXX-XXXX-XXXX` (bez maila), pokazywany raz; w bazie tylko HMAC.
- **Przed testami i premierą (12.12.2026, prośba właściciela „Zrób 1,2,3,4,5,8,9” z listy propozycji):**
  1. **Powiadomienia randek w wersji webowej:** `sendPush` / `sendPushRaw` wysyłają te same teksty (`PUSH_ES`) też przez Web Push (`notifyUsers` w `server/webpush.ts`,
     `web_push.kind = 'user'`, kolumna `user_id`), adres w aplikacji z danych powiadomienia (`pushUrl`: `/spark/<para>`, `/pending`, `/sparks`).
     Ustawienia → `WebPushCard` (w demo i w aplikacji natywnej dawny przełącznik), `POST /api/powiadomienia/web` (`{ subscription }`, `{ test: true }`), włączenie = zgoda `push`.
     Wycofanie zgody, wylogowanie (`disablePush('user')` w `signOut`) i usunięcie konta wyłączają. `sw.js` po dotknięciu przenosi otwarte okno aplikacji do rozmowy.
  2. **Klucze dostępu (passkey):** Face ID / odcisk palca zamiast kodu. `server/passkey.ts` (WebAuthn bez bibliotek: klucz SPKI z `getPublicKey`, ES256/RS256/Ed25519,
     wyzwania jednorazowe 5 min, sprawdzenie pochodzenia i rpId = host), `server/routes/passkeys.ts` (`/api/klucze-dostepu`, `…/opcje`, `…/dodaj`, `…/usun`, `…/wyzwanie`, `…/wejdz`;
     tabele `passkeys`, `passkey_challenges`; najwyżej `PASSKEYS_MAX` = 10). Klient `src/lib/passkey.ts`; Ustawienia → `PasskeyCard`, logowanie → „Wejdź kluczem dostępu”.
     „Nowy kod konta” usuwa też klucze (ktoś, kto poznał kod, mógł dodać własny). `/api/ja` zwraca `passkeys` i `createdAt` → w Odkrywaj pigułka „Zabezpiecz konto Face ID”
     (`RecoveryNudge`: dzień po założeniu, bez klucza, ✕ na tydzień; zamiast `VerifyNudge`, nigdy dwie naraz). Tylko web, poza demo.
  3. **Test w przeglądarce:** `npm run e2e` (buduje `dist` bez demo, potem `jest -c jest.e2e.config.js`; `npm run e2e:bez-budowania` bez budowania).
     `tests/e2e/localServer.ts` – prawdziwy `server/app.ts` na SQLite z Node (`tests/cloudflare.ts`, te same atrapy co `server.test.ts`) + pliki z `dist`.
     `tests/e2e/main.e2e.ts` (Playwright, 393 × 852): rejestracja w UI → druga osoba przez API → „Tak” → „¡Es un match!” → wiadomości w obie strony → Ustawienia →
     zgłoszenie z profilu → „Zabezpiecz konto”; drugi test – panel („Nowe zdjęcia”, przełącznik Szymona). `E2E_SHOTS=<katalog>` zapisuje zrzuty.
     Przy zmianie napisów na tych ekranach poprawić test.
  4. **Nowe zdjęcia w panelu:** każde nowe zdjęcie profilu (`/api/zdjecie`, `/api/zdjecia`) trafia do `photo_reviews` (`queuePhotoReview`, powiadomienie panelu najwyżej raz na godzinę);
     kafelek „Nowe zdjęcia” (`NewPhotos` w `admin.tsx`, `/api/panel/zdjecia-nowe`): „W porządku” / „Usuń zdjęcie” (z profilu, główne – następne zostaje głównym) / „Usuń i zablokuj”.
     Zdjęcie widać od razu (moderacja po dodaniu, nie przed). Zdjęcie usunięte przez osobę samo znika z listy.
  5. **Zgłoszenie z profilu osoby:** `ReportSheet` (wspólny z rozmową) – w profilu osoby linki „Wygląda na niepełnoletnią osobę?” i „Zgłoś profil” (bez rozmowy; serwer już
     pozwalał zgłosić osobę z propozycji). „Osoba niepełnoletnia”: powiadomienie „Pilne…”, w „Zgłoszonych osobach” na górze z podpowiedzią.
  8. Podział serwera – patrz „Backend”.
  9. **Profil przykładowy z przełącznikiem:** karta „Przed premierą” → „Profil przykładowy” (`POST /api/panel/przyklad`, ustawienie `przyklad` = `wylaczony`);
     `/api/status` zwraca `przyklad`, `withPreview` chowa Szymona (`setPreviewDisabled`, pamiętane w `nexo-przyklad-wylaczony`). Na premierę wyłączyć.
- **Zmiany wyglądu (12.12.2026, prośba właściciela „Zrób opcję 3 … 5-6-7-8”, potem „Zrób też tą opcję” – 1, z artefaktu „Nexo – zmiany w wyglądzie (1–8)”; 2 i 4 nie):**
  1. **Czytelność** (szkło od 13.12.2026 znowu jasne – „Liquid glass” niżej przy „Jedno szkło”; `textMuted` i `BackdropDim` zostały): ciemniejsze szkło – `LIGHT_TINT` = `rgba(26,10,20,0.42)` (było 9% bieli), `GlassFill` jasność tła 0,95 (było 1,12), płaskie `colors.glass` / `glassStrong`
     śliwkowe (0,30 / 0,46) zamiast bieli; napisy drugorzędne `textMuted` `#DDD7DE` (było `#B8B8BD`); w rozmowie tło przyciemnione ku dołowi (`Screen dim` → `BackdropDim`
     w `GlowBackground.tsx`, też w zasłonie `ScreenMotion`; u góry bez przyciemnienia, żeby osłona pod wyspą pasowała). Tło to samo. Przyciski „Nie/Tak” (`ActionBar`) mają własne szare szkło – bez zmian.
  3. **Ikony zamiast emotek** w przyciskach i znaczkach: `Icon` ma `bulb`, `hand`, `alert`, `key` – „Pytanie dnia” (`chat`), „Pomysł na randkę” (`bulb`),
     ostrzeżenie przed oszustwem (`alert`), pożegnanie i „Nie znika bez słowa” (`hand`), „Zabezpiecz konto” (`key`). Emotki zostają w treści (reakcje, teksty).
  5. **Karta w Odkrywaj:** pod opisem do 2 wspólnych zainteresowań (`sharedTags`) i „⌃ Przesuń w górę – o mnie i co Was łączy” (`CardTeaser` w `discover.tsx`);
     jedno przesunięcie w górę od razu otwiera informacje (bez dymka „Odblokuj informacje…”).
  6. **Puste ekrany:** `EmptyState` (`src/components/EmptyState.tsx`) – neonowe kafelki n e x o na orbicie z serduszkami (litery optycznie na środku kafelka),
     tytuł, jedno zdanie, główny przycisk i linki. Odkrywaj („Uzupełnij gust”, Oczekujące, „Sprawdź ponownie”), Czaty („Przejdź do Odkrywaj”), Oczekujące
     (nad stałym opisem reguły kropli).
  7. **Skala pisma i odstępów** (`tokens.ts`): `type` – caption 13/18, small 15/21, body 17/24, title 22/28, screen 28/34 (warianty `T` z niej), `MICRO` = 11,
     odstępy tylko `space` (4/8/12/16/24/32; zostały drobne 2, 3 i 6). Rozmiary wpisane w ekranach przesunięte na skalę (wysokość linii razem z nimi).
     Wyjątki z własną geometrią: `HeaderPill`, `TabBar`, `ActionBar`, `LaunchTrain`, `MatchCelebration`, logo „bye”, `TestyHero`, emotki reakcji i napisy powyżej 28.
     Nowe napisy brać ze skali, nie wpisywać innych rozmiarów.
  8. **Quiz:** postęp w wyspie (`Screen progress` → `HeaderPill` – 10 kresek i „3/10” zamiast nazwy ekranu), nad pytaniem nazwa wymiaru (Zaufanie, Dystans do siebie,
     Konflikty, Bliskość, Decyzje, Co najważniejsze), pytanie 28 px, odpowiedzi jako szklane kafelki z kółkiem wyboru; dotknięcie sam przechodzi dalej (bez „Dalej”,
     „Zapisz odpowiedzi” tylko na zainteresowaniach). Test e2e czeka na „n/10”.
- **Przed startem:** włączyć karencję nowych kont – od 4.12.2026 przełącznik w panelu (karta „Przed premierą”, ustawienie `karencja` = `wlaczona`,
  serwer odfiltrowuje konta młodsze niż `LAUNCH_GRACE_MS` w `candidatesFor`); na czas testów wyłączona, nowe konta proponowane od razu.
  Stała `NEW_ACCOUNT_GRACE_MS` w `shared/matching/compatibility.ts` zostaje 0 (demo, testy).
- Propozycje w tle: przy ruchu na stronie najwyżej co 5 minut (`sweep`), zamiast crona.
  Oczekujące po kropli (4.12.2026): `topUp` dokłada najwyżej jedną osobę naraz – pierwszą od razu, drugą po godzinie
  (`SECOND_SUGGESTION_MIN`), potem kolejną co 10 minut (`NEXT_SUGGESTION_MIN`), najwyżej 10 czekających naraz (`PENDING_CAP`). Bez limitu dziennego
  (4.12.2026, krótko był 10/dobę): brak reakcji = brak zainteresowania, więc przy 10 czekających Nexo nie dokłada; każde „tak”/„nie”
  zwalnia miejsce. Ta sama reguła dla nowych i dawnych kont. Opis: Ty → „Informacje” (`/menu/informacje`), dół „Oczekujących”
  i ramka „Ważne: jak działają Oczekujące” na `/o-nexo` przy obu przyciskach zapisu – zmieniając regułę, poprawiać wszystkie trzy. Nowe konta proponowane innym od razu (karencja wyłączona).
- Testy backendu: `tests/server.test.ts` (prawdziwy SQLite z Node jako atrapa D1).
- Algorytm dopasowań: `shared/matching` (wspólny dla aplikacji, demo i serwera).
- **Pytania quizu (4.12.2026, `QUIZ_VERSION` = 2):** 10 pytań psychologicznych o to, kim ktoś jest (`shared/matching/quiz.ts`) – zaufanie,
  dystans do siebie, konflikty, bliskość (po 2), decyzje, co najważniejsze w związku. Klucze wymiarów w kodzie bez zmian
  (tempo = Zaufanie, humor = Dystans do siebie, rozmowa = Konflikty, granice = Bliskość – nazwy pasków w `CardInfo` i profilu osoby).
  Pytanie 10 ma 8 odpowiedzi (prośba właściciela), reszta po 5 – skala liczona dla każdego pytania osobno (`toVector`, `validAnswers`).
  Konta z odpowiedziami na dawne pytania (`quiz_responses.version` < 2) mają w `/api/ja` `quizOutdated` – aplikacja raz kieruje je
  na quiz od zera z zapowiedzią „Mamy nowe pytania…” (`(main)/_layout.tsx`, `routeFor`); zapis ustawia nową wersję.
- Gust (29.11.2026): `shared/matching/looks.ts` – wygląd i styl życia (oczy, włosy, zarost, wzrost…; własne cechy
  i co się podoba, opcjonalnie). Nie filtr: zmienia procent dopasowania o `LOOKS_WEIGHT`, pasujące cechy na karcie. Ekran `/menu/gust`, tabela `looks`.
  Zapis automatyczny (12.2026): gust i przedział wieku zapisują się same 0,6 s po zmianie (bez „Zapisz”); na ekranie gustu
  karta „Twój typ według Nexo” aktualizuje się na żywo.
  Od 30.11.2026 gust wlicza się też do „Twój typ poznany w X%”: `combinedConfidence` (decyzje + `tasteCompleteness`, sam gust do 45%).
- **Bez zasad rozmowy (30.11.2026):** po obopólnym „tak” para od razu może pisać (mecz od razu `active`, nie ma `/api/zasady`,
  ekranu zasad ani limitu tempa). Stare pary w `rules_pending` serwer pokazuje jako otwarte. Tabelę `match_rules` i `shared/matching/rules.ts`
  usunięto 3.12.2026 (`DROP TABLE IF EXISTS` w `ensureSchema`). Wiadomości bez limitu.

- **Płynność i nawigacja (30.11.2026):** `src/lib/nav.ts` – sekcje główne (`goTo`: Odkrywaj, Oczekujące, Czaty, Ty)
  czyszczą stos ekranów, ekrany menu nie nawarstwiają się, `openChat` wraca do otwartego czatu (np. z profilu), `backOr` – wstecz albo do sekcji.
  Wyspa najpierw się zwija, dopiero potem zmienia ekran (bez dwóch pigułek naraz). `src/lib/api/cache.ts` (`withCache`, `peek…`) – ostatnie
  karty, pary, wiadomości, Odkrywaj i Oczekujące: ekrany startują od razu z tym, co znane (bez „Ładowanie…”), świeże dane dochodzą w tle.
- **Powrót z tła (30.11.2026):** iPhone zamyka aplikację z ekranu początkowego w tle i startuje ją od `/`. `src/lib/lastScreen.ts` zapamiętuje
  ostatni ekran (czat, profil, zakładka, menu; 6 h) i `index.tsx` wraca na niego. `webAutoUpdate` przeładowuje nową wersję tylko na zakładce
  głównej (nie w trakcie czatu, profilu, menu).
- **Bez ekranu „Granice i zgoda” (30.11.2026):** „Kogo szukam” (płeć, kogo szukasz, przedział wieku – `SeekingCard`) jest na górze
  „Twój gust”, zgody RODO z wycofaniem i „zero tolerancji” (`ConsentsSection`) w Ustawieniach; `/menu/boundaries` przekierowuje do Ustawień.
  „Twój typ” w wyspie i na zakładce „Ty” = opis zdaniami (`describeSeeking` w `copy.ts`): kogo szukasz, wiek, wygląd i styl życia z gustu
  („Bez znaczenia” pomijane), bez cech z quizu (np. „Powoli”).
- **Większa wyspa z pociągiem na /testy i w panelu (10.12.2026, prośba właściciela):** `Screen bigIsland` → `HeaderPill large` – u góry logo 31
  i nazwa 20 px (wiersz `LARGE_TOP_H` 64, zębatka 44 px w tym wierszu), pod spodem `LaunchTrain` (`src/components/LaunchTrain.tsx`, styl 1 „Metro”
  z 5 propozycji): znaczek linii „N”, „kierunek Testy/Premiera”, odliczanie co sekundę, gruba linia 1.12 → 1.01 Testy → 1.04 Premiera
  ze stacjami jak na mapie metra i świecącą kropką w dzisiejszym miejscu (daty jak w `LAUNCH_DATES`, północ w Polsce). Wysokość `LARGE_ISLAND_H` = 140; `headerSpace(…, true)`
  przesuwa treść niżej. Na /testy duża wyspa tylko na liście czatów i formularzach – w otwartej rozmowie zwykła. Po premierze tor do zdjęcia. Reszta aplikacji (randki) bez zmian.
  Czaty testerów (10.12.2026, ze zrzutów właściciela): wiadomości w zaokrąglonym, przyciemnionym okienku (`TesterChatList`), dymek ze zdjęciem
  ma szerokość zdjęcia (`PHOTO_W` + ramka, tekst pod zdjęciem); na `/testy` pole wiadomości to szklany pasek nad treścią (`Screen glassFooter`,
  przyciemniony – treść przewija się pod nim zamiast urywać się twardą krawędzią); przewijanie do czatu zostawia miejsce na dużą wyspę (`headerSpace(0, true)`).
- **„beta” przy logo (6.12.2026):** na wyspie (zamkniętej i otwartej, w całej aplikacji, na `/testy` i w panelu) obok „nexo” mały dopisek „beta”
  (`Wordmark beta` w `HeaderPill`). Po premierze usunąć `beta` z obu miejsc w `HeaderPill.tsx`.
- **Pasek zakładek poza zakładkami (6.12.2026, z nagrania właściciela; ekran „Podobieństwo” usunięto 7.12.2026):** na ekranie spoza paska soczewka i podświetlenie są schowane
  (`activeIndex` = -1, widać je tylko w czasie przeciągania), każda zakładka – też Odkrywaj – przenosi. Blokada dotknięć po przeciąganiu liczy się
  czasem (`draggedAt`, 400 ms), a przerwane przeciąganie (`canceled`) wraca soczewką na miejsce – dawniej flaga mogła zostać na stałe.
- **Animacje przejść (7.12.2026, prośba właściciela):** na webie stos ekranów nie ma własnych animacji, więc treść `Screen` (bez tła i wyspy)
  wjeżdża przy każdym pokazaniu (`ScreenMotion`, kierunek z historii w `src/lib/motion.ts`): zakładka – lekko z dołu, czat/profil/menu – z prawej,
  powrót – z lewej. Przed zmianą ekranu przez `goTo` / `backOr` / pasek zakładek treść gaśnie (`leaveThen` uruchamia wszystkie zarejestrowane
  animacje wyjścia naraz – też wyspę z ✓; „wstecz” odjeżdża w prawo). Listy (Czaty, Oczekujące) wjeżdżają po kolei (`Appear`), karta w Oczekujących
  po decyzji odjeżdża (w prawo „tak”, w lewo „nie”) i zwija miejsce (`Removable`), nowe wiadomości w rozmowie wyskakują jak dymek
  (te widoczne przy otwarciu stoją). Przy „Ogranicz ruch” bez ruchu.
  Szkło stale jasne (7.12.2026, z nagrania właściciela – karty i przyciski przez chwilę ciemne, potem jasne): na webie rodzic z `opacity` < 1
  wyłącza `backdrop-filter` w środku, więc `ScreenMotion` nie zmienia przezroczystości treści, tylko nad nią gaśnie / zapala się kopia tła
  (`curtain` z `GlowBackground`), a `Appear` i `Removable` na webie animują sam ruch. Nie dawać `opacity` na rodzicu szklanych elementów.
  Bez pustego tła przy wyjściu (7.12.2026, z przeglądu): `setLeaveAnimation(fn, ms)` podaje czas animacji, `leaveThen` przekazuje
  najdłuższy (`span`), a treść ekranu gaśnie przez cały ten czas (z czatu razem z przemianą wyspy 380 ms, z profilu ze zweryfikowaną osobą razem z chowaniem ✓). Przy okazji: podświetlenie zakładki na pasku liczone wprost w `useAnimatedStyle`
  (wcześniej przez osobną funkcję – na webie świeciła poprzednia zakładka).
- **„Wstecz” w czacie i profilu osoby (7.12.2026, z nagrania właściciela – z czatu nie dało się wrócić):** po lewej od wyspy okrągła szklana bańka ‹
  (`Screen onBack` → `HeaderPill`; `backOr('/sparks')` w czacie, `backOr('/discover')` w profilu). Pigułka jest wtedy węższa: po lewej „nexo beta” (mniejsze, `headLayout`), po prawej imię z licznikiem
  wiadomości / „Profil”. Przy otwieraniu wyspy bańka ‹ zlewa się z pigułką lustrzanie do bańki po prawej (`backGlass`), wyspa rośnie też w lewo,
  a logo i imię stoją w miejscu (`markMove`, `titleMove` z `backW`).
  Wyjście z czatu przyciskiem ‹ (7.12.2026, z nagrania – wyspa przeskakiwała): bańka ‹ wtapia się w pigułkę, pigułka rośnie w lewo,
  imię z licznikiem gaśnie, logo rośnie do zwykłego rozmiaru, zdjęcie w bańce przechodzi w kółko „Twój typ” (`exit`, `EXIT_MS` w `HeaderPill`,
  przez `setLeaveAnimation`) – po zmianie ekranu wyspa stoi tak jak na liście.
- **Pasek zakładek pamięta pozycję (7.12.2026, z nagrania właściciela):** pasek czeka pod czatem / profilem / menu – poza zakładkami soczewka
  zostaje na ostatniej zakładce (dawniej jechała na „Odkrywaj”, a po powrocie z powrotem). Po ponownym zamontowaniu startuje od razu na miejscu
  (`lastWidth`). Przeciąganie zaczęte przy lewej krawędzi ekranu (`EDGE`, gest „wstecz” iPhone'a) nie rusza soczewki.
  Powrót gestem systemu (bez `markAppBack` z `backOr`) nie dostaje animacji `ScreenMotion` – system animuje sam, bez podwójnego przejścia.
  Bez mrugania po wyjściu z czatu (7.12.2026, z nagrania): ukryty pasek zgłasza szerokość 0 – `lastWidth` zapamiętuje tylko > 0,
  a chowanie soczewki poza zakładkami jest zwykłym stylem (nie w stylu animowanym, który na webie spóźniał się o klatkę).
  Gradienty: `LinearGradient` z `src/components/Gradient.tsx` (nie wprost z `expo-linear-gradient`) – pionowe na webie w CSS,
  bo `expo-linear-gradient` przed pierwszym pomiarem rysował je poziomo (łuna tła przez klatkę pionowym pasem z lewej).
- **Jedno szkło (30.11.2026):** wszystkie szklane elementy (pasek zakładek, przyciski, pigułka i wyspa, karty, komunikaty, menu)
  mają to samo rozmycie i jasność – `GLASS_BLUR` i `LIGHT_TINT` w `src/components/GlassCard.tsx`. Nie nadpisywać tint/blur lokalnie.
  **„Liquid glass” (13.12.2026, prośba właściciela „Wdróż to w całej aplikacji”, z artefaktu „Nexo – podgląd „liquid glass””; zastąpiło ciemne szkło z „Czytelności” 12.12.2026):**
  `LIGHT_TINT` to znacznik – `GlassTint` rysuje wtedy ukośny gradient bieli 25% → 5% (`LIQUID_COLORS`), rozmycie 20 px, nasycenie 180%, bez przyciemnienia,
  ramka 35% (`RIM_ALPHA`, `glassRim` w paletach; panel – złota 35%), wewnętrzne bliki (web: `box-shadow inset`, w aplikacji natywnej gradient i linia u góry),
  cień `LIQUID_SHADOW` na `GlassCard`. W Chrome / Edge / Samsung Internet tło pod szkłem faluje (filtr SVG `nexo-liquid`, wstawiany raz, tylko w niepoprzedzonym
  `backdrop-filter` – `-webkit-` bez niego, Safari rozmywa normalnie). Na `GlassCard` (web) blik idzie za kursorem / palcem (`usePointerGlint`, styl ustawiany wprost w DOM, bez renderów).
  Płaskie `colors.glass` / `glassStrong` znowu białe (12% / 20%).
  **Prawdziwe załamanie przy brzegu (14.12.2026, z nagrań właściciela „CSS blur vs real glass”):** każde szkło „liquid glass” (`GlassTint`) ma na webie `RefractRim`
  (`src/lib/refraction.web.tsx`, natywnie `null`): pasek `BAND` (15 px, najwyżej 1/4 krótszego boku) przy krawędzi, w którym tło zagina się do środka, przy samej krawędzi odwraca, kolory się rozszczepiają,
  z blikiem od lewej góry; środek dalej rozmyty (`backdrop-filter`). Safari nie daje zajrzeć pod element, więc „to, co pod szkłem” składamy sami (`updateScene`):
  tło `zachod-gwiazdy` (jak `GlowBackground`), duże zdjęcia ze strony (`img`, ta sama domena, > `MIN_IMAGE_AREA`) i pionowe gradienty z `Gradient.tsx`
  (atrybut `data-refract-grad` – cienie na karcie, osłona pod wyspą). Jeden kontekst WebGL, pętla co klatkę rysuje tylko szkła, które się ruszyły albo gdy zmieniła się scena.
  Wartości wybrane przez właściciela suwakami w artefakcie „Nexo – prawdziwe szkło, podgląd i projekt”: brzeg 15 px, siła `FORCE` 2,0, rozszczepienie `CHROMA` 0,20,
  rozmycie środka na webie 10 px (od 14.12.2026 wieczorem 3 px – niżej; natywnie 20). Po zrzucie właściciela (tęczowe smugi świateł przez pół wyspy) każdy kolor to średnia 3 próbek wzdłuż brzegu,
  słabsze nasycenie, pasek widoczny głównie przy samej krawędzi.
  **Całe szkło jako soczewka (14.12.2026, ze zrzutu właściciela – „Popraw to szkło by było takie jak na propozycjach”, przy brzegu poszarpane tęczowe smugi):**
  gdy pod szkłem jest tylko to, co zna scena (`lensOk`: `elementsFromPoint` w 5 punktach – tło, zdjęcia ze sceny, także ich tło CSS z react-native-web, gradienty `data-refract-grad`),
  WebGL rysuje całe szkło: środek lekko powiększony (×1/0,955) i rozmyty z drugiej tekstury (scena zmniejszona `log2(rozmycie)` razy + 5 próbek), brzeg gładko zagina obraz
  (przesunięcie od zera, bez schodka), kolory rozszczepiają się 5 próbkami widma (nie 3 kopiami), nasycenie jak `saturate(180%)`, ciemniejszy pierścień grubości, Fresnel i bliki
  z lewej góry i (słabszy) z prawego dołu. Gdy pod spodem jest coś innego (lista pod paskiem zakładek, inne szkło, napisy) – sam brzeg, który gaśnie w `backdrop-filter`.
  **Bez zgadywania (15.12.2026, z nagrania właściciela – po wysunięciu „o mnie” pasek i karty pomarańczowe, w pigułce ostra bluza):** `lensOk` sprawdza geometrycznie
  wszystko, co zachodzi na szkło (`collectPainters` co ≤ 30 klatek, po ruchu co 6; też warstwy z `pointer-events: none`, z przezroczystością rodziców), pomija znane
  (zdjęcia ze sceny i ich tło CSS, `data-refract-grad`, tło `GlowBackground` z `data-refract-bg`) i to, co jest dalej w dokumencie (rysuje się nad szkłem). Gdy nie wiadomo,
  co pod szkłem – zamiast zginać zgadywany obraz, WebGL dokłada same bliki na krawędzi.
  Domyślne rozmycie środka 3 px (było 10; `GLASS_BLUR` na webie 3), (od 15.12.2026 stałe – „Jedno stałe Liquid Glass” niżej).
  Ekran z własnym tłem podaje je przez `setRefractBackdrop` (start ze szklaną kulą). Nowe tło pod szkłem, którego tu nie ma (np. kolorowy blok), da na brzegu inny kolor – dopisać do sceny. Wyspa w menu: jedna warstwa `GlassTint`. `ActionBar` ma własne szare wypełnienie, ale bliki ze wspólnego `GlassFill`.
  **Jedno stałe „Liquid Glass” (15.12.2026, prośba właściciela „bez możliwości konfiguracji, tylko suwak tak jak jest w iPhone”; zastąpiło zestawy i 4 suwaki z 14.12.2026):**
  Ty → „Liquid Glass” (`/menu/szklo`, kafelek `szklo` do wyspy, ikona `drop`): podgląd szkła nad zdjęciem i jeden przełącznik z przesuwanym kciukiem
  Przezroczyste / Przyciemnione (jak iOS: Ekran i jasność → Liquid Glass). Stałe: brzeg 15 px, siła 2,0, tęcza 0,20, prawdziwe szkło zawsze włączone.
  Przezroczyste – rozmycie 3 px (od wieczora 0 – niżej); Przyciemnione – 10 px i ciemna warstwa `rgba(18,6,13,0.38)` w `GlassTint` (zmienna CSS `--nexo-glass-dim`). `src/lib/glassPrefs.ts`
  (`setGlassMode`, zapis `nexo-szklo-v3` na urządzeniu), rozmycie przez `--nexo-glass-blur`. `Slider.tsx` usunięty. Natywnie – tylko napis, że załamanie działa w przeglądarce.
  **Czyste szkło jak na nagraniu (15.12.2026 wieczorem; wcześniej tego dnia próba „liquid metal” – chrom – wycofana na prośbę właściciela „zostań jednak przy Liquid Glass”):**
  Przezroczyste: środek w WebGL bez rozmycia (`blur` 0 → `sharp` 1), prawie bez powiększenia (×1/0,98) i bez podbijania kolorów (nasycenie 1,12), szerszy pas wygięcia
  (`band` 22 px, najwyżej 35% krótszego boku – `BAND_PART`), biała mgiełka `GlassTint` tylko 7% (`--nexo-glass-hi/-lo`). `backdrop-filter` (`css` w `MODES`) zostaje 6 px –
  działa tylko tam, gdzie pod szkłem są napisy i listy (tryb samych blików), żeby pasek zakładek nad listą był czytelny. Przyciemnione bez zmian (10 px, 25% bieli).
  Ostrość na iPhonie (15.12.2026, zrzut właściciela – w szkle zdjęcie rozmazane i w pikselach, obok ostre, do tego druga linia przy ramce): scena składana
  ×`devicePixelRatio` (najwyżej ×3, do `MAX_TEXTURE_SIZE` – `sceneDpr`), rozmyta tekstura zmniejszana o tyle razy więcej; skrajny piksel płótna kryje w pełni
  (`aa` + 1,5), rozrzut widma przy brzegu `CHROMA` × 0,4 (było × 1,2 – mlecznie rozmazany brzeg).
  Porównanie z nagraniem na paskach (15.12.2026, „Dalej nie jest jak na nagraniu”; stanowisko: ten sam shader nad paskami jak w wideo): wygięcie było za mocne i za szerokie –
  cała pigułka była krzywym lustrem. Teraz `force` 0,8 (było 2,0), pas `BAND_PART` 20% krótszego boku (było 35%), środek ostrego szkła powiększony ×1/0,87
  (jak na nagraniu), ciemny pierścień, biała poświata (Fresnel) i bliki przy ostrym szkle słabsze (`clear` w shaderze); Przyciemnione jak dotąd.
  **Krawędź przewijania jak w iOS (15.12.2026, nagranie właściciela z „Ty” – „Wszystko jest nie tak”: treść wchodziła pod godzinę i wyspę, prześwitywała przez pigułkę,
  pasek zakładek jaskrawo pomarańczowy):** `EdgeCover` (`GlowBackground.tsx`) – na przewijanych ekranach z wyspą (`Screen`, bez `underIsland`; poza `ScreenMotion`) kopia tła
  kryjąca do dołu pigułki i (z `tabBar`) od góry paska zakładek, dalej gaśnie na 28 px (CSS `mask-image`). `data-refract-cover` mówi `refraction.web.tsx`, że treść pod pasami
  jest niewidoczna (`coverBands` w `lensOk`), więc wyspa i pasek zostają czystą soczewką nad tłem. Nasycenie `backdrop-filter` wspólnego szkła z `--nexo-glass-sat`
  (Przezroczyste 115%, Przyciemnione 180%). Płótno szkła do ×3 gęstości (było ×2).

## Panel

- **Wygląd (29.11.2026): styl 6 „Grafit i złoto”** – od 7.12.2026 tylko panel (`/admin`; wcześniej też nabór `/testy`, zgłoszenia i czat testera) – `GOLD_PALETTE` w `src/theme/palette.tsx` przez `PaletteProvider`; wspólne elementy biorą kolory z `usePalette()`.
  Reszta aplikacji (randki): `DEFAULT_PALETTE` – od 30.11.2026 neutralne szarości, różowy jako akcent. Tło (7.12.2026, wybór właściciela – wariant B
  z PDF „Serce na zachodzie słońca”, bez serca): obraz `assets/bg/zachod-gwiazdy.jpg` (śliwka u góry, malinowy róż, pomarańcz na dole – przyciemniony
  pod paskiem zakładek, drobne gwiazdy) – `backdrop` / `backdropBase` w palecie, rysuje `GlowBackground` (web: tło CSS, bez czekania na wczytanie).
  Dawne tła usunięte: Z8 „Zachód nieba” (łuna `sky`) i wcześniejsze.
  Od 7.12.2026 (prośba właściciela „wszystko wdróż”) to samo tło wszędzie: panel `/admin` (`GOLD_PALETTE` – obraz jako `backdrop`, akcenty złote,
  jaśniejszy `textMuted`), `/testy` i `/menu/feedback` przeszły na `TESTY_PALETTE` (= `DEFAULT_PALETTE` z różowymi akcentami zamiast złota, ale szeryfowe nagłówki jak wcześniej i w panelu), `/o-nexo` – `public/zachod-gwiazdy.jpg`
  w `body::before` (karty `.glass` ciemniejsze z rozmyciem). Wspólne elementy naboru (`IosForm`, `TesterChat`, `TestyHero`, `MediaThumb`) biorą kolory
  z `usePalette()` – bez wpisanych złotych kolorów; `GoldButton` = gradient `accent2` → `accent`.

- `/admin` – panel na hasło `ADMIN_KEY` (5 błędnych = 15 min blokady), uproszczony 3.12.2026: kod dla testerów z kontami nim
  założonymi, Testerzy (czy mają konto; „Wycisz na czacie”; „Usuń z zapisu” – `POST /api/panel/testerzy/usun`: zapis, przepustki i wiadomości na czatach,
  konto w aplikacji zostaje), Czat (wspólny, z moderacją), Błędy i pomysły, Zgłoszone osoby (od 3.12.2026 ekran dla `/api/panel/moderacja`:
  zgłoszenia „Zgłoś” z rozmów i wiadomości zatrzymane automatycznie; zgłoszony jest od razu `suspended`; „Zablokuj konto” = `banned`,
  „W porządku” wraca do `active`, „Fałszywe zgłoszenie” dodatkowo `false_reports` zgłaszającemu – po 3 nie zgłasza), na dole Ustawienia
  (strona, rejestracja). Od 4.12.2026 na górze karta „Dziś” (`/api/panel/dzis`: osoby, które weszły – `profiles.last_seen` zapisywane w `requireUser`
  raz na dobę, decyzje, dopasowania, wiadomości, nowe konta; obok wczoraj), zakładka „Weryfikacja zdjęć” i karta „Przed premierą · 1.04.2027”
  (`/api/panel/premiera`: strona, rejestracja, karencja z przełącznikiem `/api/panel/karencja`, zaległe zgłoszenia / selfie / błędy + lista rzeczy poza panelem).
  Od 5.12.2026 lista testerów bez przycisków (dotknięcie = szczegóły), a pod zębatką w wyspie: „Zarządzanie testerami” (lista od ostatnio aktywnych,
  szczegóły: ostatnia aktywność na `/testy` i w aplikacji, dane z zapisu, liczba wiadomości i zgłoszeń, „Nowe hasło”, „Wycisz”, „Usuń z zapisu”,
  „Zobacz profil na Nexo”) i „Profile na Nexo” (`GET /api/panel/profile`: zdjęcie, imię, wiek, miasto, opis, zainteresowania, stan, aktywność,
  decyzje, dopasowania, wiadomości, zgłoszenia – bez płci i tego, kogo ktoś szuka). Ostatnia aktywność: `testers.last_active_at`
  (w `requireTester`) i `profiles.last_active_at` (w `requireUser`), zapis najwyżej co 2 minuty.
  Statystyki i usuwanie wszystkich kont zostały tylko w API (bez ekranu). W demo otwiera się bez hasła (przykładowe wpisy).
- `/o-nexo` (4.12.2026) – „Co będziesz testować?”: statyczna strona `public/o-nexo.html` (z artefaktu „Nexo – zostań testerem”, neonowy styl,
  poza aplikacją – Expo kopiuje `public/` do `dist`, Cloudflare podaje ją pod `/o-nexo`). Przycisk na `/testy` otwiera ją pełnym przejściem.
  Przy zmianach w aplikacji (quiz, funkcje) poprawiać też jej tekst. Przyciski zawsze na środku (prośba właściciela 4.12.2026).
- `/testy` – wejście (6.12.2026, wariant B z artefaktu „Nexo – nowe wejście na /testy (A–C)”, telefon z wariantu C): `TestyHero` –
  wizualizacja jak na `/o-nexo` (telefon z kartą i 93%, dymki), „Ktoś, kto ma podobnie.” (9.12.2026, wcześniej „Randki od tego, kim jesteś.”), 3 kroki, daty 18–35 / 1.01 / 1.04, niżej formularz.
  Formularz i przyciski zapisu oraz wejścia nickiem w stylu A (prośba właściciela 6.12.2026, `src/components/IosForm.tsx`): grupy pól jak w ustawieniach iPhone'a
  (`Group`, `InputRow`, nagłówki wersalikami), przełącznik segmentowy iPhone / Android / Przeglądarka, złote suwaki zamiast pól wyboru,
  złoty przycisk z gradientem (`GoldButton`) i linki tekstowe (`TextLink`).
- `/testy` – publiczny zapis do testów (po zapisie czat i „Zgłoś problem lub pomysł”), `/menu/feedback` – zgłoszenie problemu (tylko testerzy:
  przepustka z zapisu albo zalogowane konto)
  – wymagany opis (min. 10 znaków); przy rodzaju „Błąd” także 1–3 zdjęcia lub nagrania ekranu, pomysł/pytanie/inne – pliki opcjonalne
  (`mediaRequired` w `src/lib/feedback.ts`; JPEG/PNG do 3 MB, MP4/MOV/WebM do 50 MB; R2 `f/<zgłoszenie>/…`,
  wysyłka z przepustką `uploadToken`, podgląd w panelu przez podpisany adres z obsługą Range dla wideo).
  Pod każdym plikiem w panelu „⬇ Pobierz” (7.12.2026, `downloadMedia` w `MediaThumb.tsx`): podpisany adres z `&pobierz=1` –
  serwer dokłada `Content-Disposition: attachment`, plik zapisuje się jako `nexo-zgloszenie-<nr>-<n>.<rozszerzenie>`.
