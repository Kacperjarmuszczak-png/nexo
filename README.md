# Nexo

**Ktoś, kto ma podobnie.** Mobilna aplikacja randkowa (interfejs po polsku), która ma jedno zadanie: pomóc znaleźć osobę o podobnych wartościach, poczuciu humoru i tempie poznawania się. Nexo nikogo nie ocenia. Jest darmowe, bez płatnych funkcji i reklam. Start: **1 kwietnia 2027**.

Ten katalog zawiera MVP: schemat bazy z RLS, logowanie kodem e-mail, quiz, trening z przesuwaniem, algorytm podobieństwa, sekcję Oczekujące, Iskrę z zasadami rozmowy i czatem, moderację, usuwanie konta (także we dwoje: „Znaleźliśmy się”), testy i szkice dokumentów prawnych.

## Stos

| Warstwa | Technologia | Dlaczego |
|---|---|---|
| Aplikacja | Expo SDK 58 (React Native 0.88) + TypeScript, expo-router | jeden kod na iOS/Android (i web do podglądu), aktualizacje OTA przez EAS |
| Gesty i animacje | react-native-gesture-handler 3, Reanimated 4 | płynne przesuwanie kart na wątku UI |
| Backend | Supabase: Postgres + RLS, Auth (OTP e-mail), Realtime, Storage, Edge Functions (Deno), pg_cron | open source, darmowy próg, region UE – ważne dla RODO i projektu non-profit |
| Powiadomienia | expo-notifications + Expo Push API | bez własnej infrastruktury |
| Testy | Jest (jest-expo), scenariusz SQL na Postgresie, `deno check` | algorytm, kontrast, uprawnienia bazy |

## Szybki start (tryb demo – bez backendu)

Wymagania: Node 20+.

```bash
npm install
npm run web          # albo: npm start → aplikacja Expo Go na telefonie
```

**Strona demo:** https://kacperjarmuszczak-png.github.io/nexo/ – publikuje ją automatycznie `.github/workflows/pages.yml` po każdej zmianie na `master` (jednorazowo: Settings → Pages → Source: „GitHub Actions”; dla prywatnego repozytorium Pages wymaga płatnego planu GitHub albo repozytorium publicznego).

**Na ekranie początkowym iPhone'a:** otwórz stronę w Safari → Udostępnij → „Do ekranu początkowego”. Nexo uruchamia się wtedy jak aplikacja (pełny ekran, ikona), a dane demo zostają w pamięci przeglądarki między uruchomieniami. Ikony generuje `node scripts/make-icons.js`.

Paczkę do hostingu pod dowolną ścieżką buduje też `npm run build:demo` (wynik: `dist-demo/nexo.html` + pliki obok; działa pod dowolną ścieżką).

Bez zmiennych `EXPO_PUBLIC_SUPABASE_*` aplikacja startuje w **trybie demo**: wszystko działa w pamięci, z tym samym algorytmem co serwer. Kod logowania w demo to `123456`. Osoby w Odkrywaj/Oczekujących to fikcyjne profile przykładowe.

## Uruchomienie z lokalnym Supabase

Wymagania: Docker, [Supabase CLI](https://supabase.com/docs/guides/cli) (`npx supabase …` też działa).

```bash
npm install
npx supabase start                 # baza, auth, storage, realtime, studio
npx supabase db reset              # migracje + seed (konta demo, słowa moderacji, sekrety Vault)
cp supabase/functions/.env.example supabase/functions/.env
npx supabase functions serve --env-file supabase/functions/.env
cp .env.example .env               # wpisz URL i anon key z `npx supabase status`
npm start
```

- Kody logowania przychodzą do Mailpit/Inbucket: http://127.0.0.1:54324
- Konta demo z seeda: `ala@`, `ola@`, `maja@`, `kuba@`, `piotr@`, `tomek@`, `alex@`, `ewa@nexo.test` (zalogujesz się kodem z Mailpit).
- Studio: http://127.0.0.1:54323
- Ręczne wygenerowanie dziennych propozycji (zamiast czekać na pg_cron):
  ```bash
  curl -X POST http://127.0.0.1:54321/functions/v1/daily-suggestions -H "x-cron-secret: dev-cron-secret"
  ```
- Nadanie roli moderatora: w SQL `insert into moderators values ('<uuid użytkownika>');`, potem `select moderation_resolve(<id>, 'cleared' | 'banned', 'notatka');`.

### Produkcja (Supabase w chmurze, region UE)

1. Utwórz projekt (np. Frankfurt), `npx supabase link --project-ref <ref>`, `npx supabase db push`.
2. **Nie uruchamiaj `seed.sql` na produkcji.** Zamiast tego w SQL:
   ```sql
   select vault.create_secret('<losowe 64+ znaków>', 'nexo_attr_key');
   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
   select vault.create_secret('<losowy sekret>', 'cron_secret');
   ```
3. `npx supabase secrets set CRON_SECRET=<ten sam sekret>` i `npx supabase functions deploy`.
4. W Auth włącz e-mail OTP i własny SMTP; ustaw `extra.eas.projectId` w `app.json` (`npx eas-cli init`) dla powiadomień.
5. Lista kontrolna przed startem: konsultacja prawna (`docs/legal`), DPIA, zewnętrzna weryfikacja wieku, licencjonowane ilustracje profili treningowych, procedura moderacji i odwołań.

## Testy

```bash
npm test                 # Jest: algorytm dopasowania, moderacja, zasady rozmowy, kontrast WCAG tokenów (57 testów)
npm run typecheck        # TypeScript
PGUSER=postgres npm run test:sql   # migracje + seed + scenariusz end-to-end na zwykłym Postgresie (bez Dockera)
npm run check:functions  # typy Edge Functions (wymaga Deno)
```

Scenariusz SQL (`supabase/tests/scenario.sql`) sprawdza m.in.: brak dostępu klienta do danych zaszyfrowanych i puli dopasowań, widoczność profili tylko po propozycji, powstawanie pary dopiero po obopólnym zatwierdzeniu, blokadę czatu do czasu ustalenia zasad przez obie osoby, łączenie zasad (wolniejsze tempo), limit wiadomości, automatyczne zawieszenie po obeldze, ukrycie wiadomości, przywrócenie przez moderatora, zgłoszenie z natychmiastowym zawieszeniem, odrzucenie osób < 18 lat, wymaganie zgody art. 9, wycofanie zgody z usunięciem danych i kaskadowe usunięcie konta.

## Jak działa dopasowanie

Kod: `supabase/functions/_shared/matching/` – czysty TypeScript bez zależności, używany przez aplikację (tryb demo), Edge Functions i testy.

1. **Wektor odpowiedzi** – 10 pytań (tempo, humor, rozmowa, granice po 2; styl życia i wartości po 1), każde na 5-stopniowej skali → wektor w [0,1]¹⁰.
2. **Filtry twarde** – oboje aktywni i 18+, wiek w przedziałach *obu* stron, brak blokad/zgłoszeń/wcześniejszych decyzji oraz **wzajemne „szukam”**: `B.płeć ∈ A.szuka` i `A.płeć ∈ B.szuka`. Osoby homo-, hetero-, biseksualne i inne trafiają wyłącznie do osób, które szukają dokładnie ich – bez niezręcznych sytuacji i pola do homofobii. Nexo nie pyta o etykietę orientacji.
3. **Uczenie z przesunięć** – po 15 przesunięciach (i każdej kolejnej decyzji):
   - cel = ½·moje odpowiedzi + ½·średnia osób „mój typ”,
   - waga pytania = 0,5 + |średnia „mój typ” − średnia „nie mój typ”| (pytania, które różnicują wybory, liczą się bardziej),
   - lubiane tagi = częstsze u „mój typ” niż u „nie mój typ”.
4. **Wynik kierunkowy** A→B = 0,85·ważone podobieństwo odpowiedzi do celu A + 0,15·Jaccard(tagi lubiane przez A, tagi B).
5. **Iskra (%)** = √(A→B · B→A) – obie strony muszą pasować do siebie nawzajem.
6. **Oczekujące** – pg_cron raz dziennie wywołuje `daily-suggestions`: przelicza modele, zapisuje do 5 propozycji (iskra ≥ 55%) i wysyła push.
7. **Postęp poznawania typu** = min(1, decyzje/40) · (0,6 + 0,4·spójność wyborów).

## Prywatność i bezpieczeństwo (skrót)

- **18+**: data urodzenia + oświadczenie, sprawdzane też w bazie; interfejs `AgeVerificationProvider` (`src/lib/ageVerification.ts`) pod zewnętrznego dostawcę.
- **RODO art. 9**: osobna, wyraźna zgoda; płeć i szukane płcie zaszyfrowane (`pgp_sym_encrypt`, klucz w Supabase Vault), tabela niedostępna z API; wycofanie zgody usuwa te dane.
- **RLS na każdej tabeli**; status konta, propozycje, pary i moderacja zmieniane wyłącznie przez funkcje bazy.
- **Zdjęcia** w prywatnym buckecie, dostęp tylko dla osób z propozycji/pary, linki ważne 1 h, EXIF usuwany.
- **Zero tolerancji**: filtr słów w bazie (wspólna normalizacja z TS) i zgłoszenia od razu zawieszają konto → kolejka moderatora; ochrona przed nadużywaniem zgłoszeń (limity, licznik fałszywych zgłoszeń).
- **Usuwanie**: pełne usunięcie konta (Storage + auth + kaskada) i „Znaleźliśmy się” po potwierdzeniu przez obie osoby.
- Szkice do konsultacji z prawnikiem: [`docs/legal/polityka-prywatnosci.md`](docs/legal/polityka-prywatnosci.md), [`docs/legal/regulamin.md`](docs/legal/regulamin.md), [`docs/legal/dpia-szkic.md`](docs/legal/dpia-szkic.md).

## Struktura

```
src/app/                    ekrany (expo-router): start, auth, onboarding (wiek i zgody, profil, quiz,
                            jak to działa, trening), (main) Odkrywaj/Oczekujące/Iskry, podobieństwo,
                            iskra (zasady, czat), menu (granice i zgoda, ustawienia), dokumenty
src/components/             tło z poświatą, szkło, przyciski ≥ 44 px, logo, karta do przesuwania, pasek zakładek, pigułka menu
src/lib/api/                NexoApi: remote (Supabase) i demo (w pamięci)
src/theme/tokens.ts         kolory, typografia, kontrast
supabase/migrations/        schemat, funkcje i wyzwalacze, RLS + Storage, pg_cron
supabase/functions/         learn, discover, daily-suggestions, notify, delete-account, found-each-other
supabase/functions/_shared/matching/   algorytm (jedno źródło prawdy)
supabase/tests/             scenariusz SQL
tests/                      testy Jest
docs/legal/                 szkice dokumentów prawnych
```

## Poza MVP

Panel moderatora w aplikacji, wysyłanie zdjęć i wideo w czacie (zasady są już zapisywane i pokazywane), zewnętrzna weryfikacja wieku, eksport danych (prawo do przenoszenia), licencjonowane ilustracje profili treningowych, wersja angielska.

---

© 2026 Kacper Jarmuszczak, twórca aplikacji Nexo.
