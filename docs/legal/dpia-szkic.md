# Ocena skutków dla ochrony danych (DPIA) – zarys

> **SZKIC DO KONSULTACJI Z PRAWNIKIEM / IOD.** Przetwarzanie na dużą skalę danych mogących ujawniać orientację seksualną (art. 9 RODO) oraz automatyczne dopasowywanie osób najpewniej wymaga przeprowadzenia DPIA przed startem (art. 35 RODO, wykaz PUODO rodzajów operacji wymagających oceny skutków). Ten dokument to punkt wyjścia.

## 1. Opis operacji

- Cel: dopasowywanie osób o podobnych odpowiedziach i preferencjach, które wzajemnie siebie szukają.
- Dane: skrót kodu konta (bez e-maila), data urodzenia, imię, zdjęcie (opcjonalnie), opis, odpowiedzi quizu, tagi, płeć i szukane płcie (art. 9), decyzje, wiadomości, zgłoszenia.
- Systemy: aplikacja Expo, Cloudflare Pages Functions (API), D1 (baza), R2 (zdjęcia), Expo Push.
- Przepływ: aplikacja → API /api (Cloudflare, sesja z tokenem) → baza D1; sekrety (CODE_PEPPER, ATTR_KEY, ADMIN_KEY) tylko po stronie serwera.

## 2. Niezbędność i proporcjonalność

- Zbieramy płeć i szukane płcie, bez etykiety orientacji – minimalny zakres potrzebny do wzajemnego dopasowania.
- Brak lokalizacji, brak reklam, brak profilowania marketingowego.
- Dane art. 9 tylko na podstawie wyraźnej zgody, z możliwością wycofania skutkującą usunięciem danych.

## 3. Ryzyka i środki

| Ryzyko | Skutek | Środki (zaimplementowane w MVP) | Do zrobienia |
|---|---|---|---|
| Ujawnienie orientacji (wyciek bazy) | bardzo poważny – dyskryminacja, przemoc | szyfrowanie `pgp_sym_encrypt` kluczem w Vault; brak dostępu do tabeli z API (RLS bez polityk) | rotacja klucza, ograniczenie dostępu do Vault, audyt dostępu |
| Wnioskowanie o orientacji z dopasowań | poważny | inni widzą tylko „Nexo Ci tę osobę zaproponowało”; brak publicznych profili i wyszukiwarki | testy penetracyjne |
| Dostęp do zdjęć przez osoby nieuprawnione | poważny | prywatny bucket, polityki Storage oparte na `can_view_profile`, linki ważne 1 h, usuwanie EXIF | skanowanie zdjęć pod kątem treści niedozwolonych |
| Nękanie, mowa nienawiści | poważny | czat dopiero po obopólnym zatwierdzeniu, zasady rozmowy, filtr słów, natychmiastowe zawieszenie, blokady | szkolenie moderatorów, SLA, panel moderatora |
| Fałszywe zgłoszenia (wykorzystanie zawieszenia przeciw komuś) | średni | limit 5 zgłoszeń/dobę, zgłaszać można tylko osoby z propozycji/pary, licznik fałszywych zgłoszeń | szybka ścieżka weryfikacji |
| Osoby niepełnoletnie | bardzo poważny | data urodzenia + oświadczenie, kontrola w bazie (funkcje odrzucają < 18) | zewnętrzna weryfikacja wieku przed startem |
| Przejęcie konta | poważny | osobisty kod konta (ok. 59 bitów, w bazie tylko HMAC), limit prób logowania, nowy kod unieważnia sesje, sesja w Keychain/Keystore | opcjonalnie passkeys |
| Transfer poza EOG (push) | średni | push bez danych wrażliwych w treści | ocena mechanizmu transferu |

## 4. Prawa osób

Dostęp, sprostowanie, usunięcie (pełne usunięcie konta, „Znaleźliśmy się”), wycofanie zgody (usuwa dane art. 9), przenoszenie [do zaimplementowania: eksport danych w formacie JSON].

## 5. Konsultacje i decyzja

[Do uzupełnienia: opinia IOD/prawnika, ocena ryzyka rezydualnego, ewentualna uprzednia konsultacja z PUODO (art. 36 RODO).]

---

© 2026 Kacper Jarmuszczak, twórca aplikacji Nexo.
