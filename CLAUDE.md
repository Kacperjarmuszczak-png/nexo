# Nexo

Aplikacja randkowa (Expo / React Native + Supabase). Wersja demo (web, dane tylko w przeglądarce) publikuje się
sama na GitHub Pages z gałęzi `master`: https://kacperjarmuszczak-png.github.io/nexo/

## Sposób pracy

- Rozmowa **po polsku**. Komentarze i commity po polsku, w konwencji projektu.
- **Zmiany od razu na `master` (decyzja właściciela 29.11.2026, tak jak na stronie fotograficznej):** gotową
  i sprawdzoną zmianę (`npx tsc --noEmit`, `npx jest`, przy zmianach bazy `./scripts/test-sql.sh`, wygląd w przeglądarce
  393 × 852) commituj i wysyłaj na `master` bez pytania – strona demo przebudowuje się sama w kilka minut.
- Podagenci do lekkiej pracy: tańszy model (ustawione w `.claude/settings.json`).

## Panel

- `/admin` – panel moderatora: zgłoszenia osób, problemy i pomysły, nabór testerów (eksport CSV).
- `/testy` – publiczny zapis do testów, `/menu/feedback` – zgłoszenie problemu.
- W demo panel otwiera każdy (przykładowe wpisy). Z Supabase tylko konta z tabeli `moderators`.
