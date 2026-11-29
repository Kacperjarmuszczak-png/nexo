# Nexo

Aplikacja randkowa (Expo / React Native). Dwie wersje strony:
- **prawdziwa** – Cloudflare Pages (strona + API `functions/` → `server/app.ts`, baza D1 `DB`, zdjęcia R2 `ZDJECIA`),
  buduje się sama z `master` (`npm run build:cloudflare`, katalog `dist`), tak jak strona fotograficzna;
- **demo** – GitHub Pages (`.github/workflows/pages.yml`, dane tylko w przeglądarce): https://kacperjarmuszczak-png.github.io/nexo/

## Sposób pracy

- Rozmowa **po polsku**. Komentarze i commity po polsku, w konwencji projektu.
- **Zmiany od razu na `master` (decyzja właściciela 29.11.2026, tak jak na stronie fotograficznej):** gotową
  i sprawdzoną zmianę (`npx tsc --noEmit`, `npx jest`, wygląd w przeglądarce 393 × 852) commituj i wysyłaj na `master`
  bez pytania – obie strony przebudowują się same w kilka minut.
- Podagenci do lekkiej pracy: tańszy model (ustawione w `.claude/settings.json`).

## Backend (Cloudflare)

- `server/app.ts` – wszystkie adresy `/api/...`; `server/db.ts` – tabele D1 (tworzą się same przy pierwszym zapytaniu,
  nowe kolumny dopisywać przez `ALTER TABLE` w `ensureSchema`, jak w `functions/_lib.js` strony foto).
- Sekrety w Cloudflare (Settings → Variables and Secrets): `CODE_PEPPER` (skróty kodów kont i sesji), `ATTR_KEY`
  (szyfrowanie płci i tego, kogo ktoś szuka – RODO art. 9), `ADMIN_KEY` (hasło panelu). Zmiana `CODE_PEPPER`
  unieważnia wszystkie kody kont, zmiana `ATTR_KEY` – zaszyfrowane dane. Nie zmieniać po starcie.
- Logowanie: osobisty kod konta `NEXO-XXXX-XXXX-XXXX` (bez maila), pokazywany raz; w bazie tylko HMAC.
- Propozycje w tle: przy ruchu na stronie najwyżej co 5 minut (`sweep`), zamiast crona.
- Testy backendu: `tests/server.test.ts` (prawdziwy SQLite z Node jako atrapa D1).
- Algorytm dopasowań: `shared/matching` (wspólny dla aplikacji, demo i serwera).

## Panel

- `/admin` – panel moderatora na hasło `ADMIN_KEY` (5 błędnych = 15 min blokady): zgłoszenia osób, problemy
  i pomysły, nabór testerów (eksport CSV), statystyki. W demo otwiera się bez hasła (przykładowe wpisy).
- `/testy` – publiczny zapis do testów, `/menu/feedback` – zgłoszenie problemu.
