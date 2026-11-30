# Polityka prywatności aplikacji Nexo

> **SZKIC DO KONSULTACJI Z PRAWNIKIEM.** Dokument przygotowany na etapie MVP. Nie stanowi porady prawnej i przed udostępnieniem aplikacji (planowany start: 1 kwietnia 2027 r.) musi zostać zweryfikowany przez prawnika specjalizującego się w ochronie danych osobowych. Fragmenty w nawiasach kwadratowych wymagają uzupełnienia.

Wersja: szkic-2026-11

## 1. Kto jest administratorem danych

Administratorem danych osobowych jest [imię i nazwisko / nazwa podmiotu, adres, NIP/REGON jeśli dotyczy], twórca aplikacji Nexo (dalej: „Nexo”, „my”). Kontakt w sprawach danych osobowych: [adres e-mail]. [Jeśli zostanie wyznaczony: Inspektor Ochrony Danych – dane kontaktowe.]

## 2. Czym jest Nexo i jak to wpływa na dane

Nexo to bezpłatna, niekomercyjna aplikacja, która pomaga znaleźć osobę o podobnych wartościach, poczuciu humoru i tempie poznawania się. Nie ma płatnych funkcji, reklam ani sprzedaży danych. Zbieramy tylko te dane, bez których dobieranie osób nie mogłoby działać (zasada minimalizacji, art. 5 ust. 1 lit. c RODO).

## 3. Jakie dane przetwarzamy

| Kategoria | Przykłady | Skąd | Po co |
|---|---|---|---|
| Dane konta | skrót (HMAC) osobistego kodu konta, sesje logowania | generowane przez Nexo | logowanie; nie zbieramy adresu e-mail ani numeru telefonu |
| Wiek | data urodzenia | od Ciebie | weryfikacja 18+, dopasowanie przedziału wieku; innym pokazujemy tylko liczbę lat |
| Profil | imię, opcjonalne zdjęcie i opis | od Ciebie | pokazanie Cię osobom, które Nexo Ci zaproponuje |
| **Dane szczególnej kategorii** | to, kim jesteś (płeć) i kogo szukasz | od Ciebie | wyłącznie dopasowanie osób szukających siebie nawzajem |
| Odpowiedzi i zainteresowania | 10 odpowiedzi quizu, do 6 tagów | od Ciebie | obliczanie podobieństwa („iskry”) |
| Wybory | przesunięcia na fikcyjnych profilach treningowych, decyzje „zatwierdź/odrzuć” | Twoja aktywność | nauka Twojego typu przez algorytm |
| Rozmowy | wiadomości, ustalone zasady rozmowy | Twoja aktywność | czat z osobą z pary, egzekwowanie zasad |
| Bezpieczeństwo | zgłoszenia, blokady, decyzje moderatora | Ty / inne osoby / system | ochrona użytkowników, zero tolerancji dla złego traktowania |
| Zgody | rodzaj, wersja i data zgody lub jej wycofania | Twoja aktywność | wykazanie zgodności z RODO (rozliczalność) |
| Powiadomienia | token urządzenia (Expo Push) | Twoje urządzenie | powiadomienia o nowych propozycjach i Iskrach (tylko po włączeniu) |

Nie zbieramy lokalizacji. Ze zdjęć usuwamy metadane (np. GPS) przed wysłaniem.

## 4. Dane szczególnej kategorii (art. 9 RODO)

Informacja o tym, kim jesteś i kogo szukasz, może ujawniać Twoją orientację seksualną. Dlatego:

- przetwarzamy ją **wyłącznie na podstawie Twojej wyraźnej zgody** (art. 9 ust. 2 lit. a RODO), wyrażonej osobnym, niezaznaczonym domyślnie polem;
- zbieramy jedynie płeć i zbiór płci, których szukasz – **nie pytamy o etykietę orientacji**;
- przechowujemy ją **zaszyfrowaną** (szyfrowanie AES-GCM po stronie serwera kluczem przechowywanym jako sekret w Cloudflare, oddzielnie od bazy, dodatkowo szyfrowanie dysków u dostawcy);
- **nikomu jej nie pokazujemy** – inne osoby widzą jedynie, że Nexo Ci je zaproponowało;
- możesz **w każdej chwili wycofać zgodę** (Menu → Granice i zgoda). Wtedy niezwłocznie usuwamy te dane i wstrzymujemy dobieranie osób. Wycofanie zgody nie wpływa na zgodność z prawem przetwarzania przed jej wycofaniem.

## 5. Podstawy prawne

- art. 6 ust. 1 lit. b RODO – świadczenie usługi zgodnie z regulaminem (konto, profil, dopasowanie, czat);
- art. 9 ust. 2 lit. a RODO – wyraźna zgoda na dane szczególnej kategorii;
- art. 6 ust. 1 lit. c RODO – obowiązki prawne (np. odpowiedź na żądania uprawnionych organów);
- art. 6 ust. 1 lit. f RODO – prawnie uzasadniony interes: bezpieczeństwo użytkowników, moderacja, ochrona przed nadużyciami, dochodzenie roszczeń;
- art. 6 ust. 1 lit. a RODO – zgoda na powiadomienia push.

## 6. Automatyczne dopasowanie

Nexo automatycznie dobiera osoby na podstawie odpowiedzi, zainteresowań i Twoich wyborów. Wynik („iskra”) to jedynie propozycja – o tym, czy chcesz kogoś poznać, decydujesz Ty. Dopasowanie nie wywołuje wobec Ciebie skutków prawnych ani w podobny sposób istotnie na Ciebie nie wpływa w rozumieniu art. 22 RODO. [Do weryfikacji przez prawnika.] Na ekranie „Podobieństwo” wyjaśniamy, z czego wynika wynik.

Automatyczna moderacja wiadomości (lista słów) może wstrzymać konto do czasu weryfikacji przez człowieka – moderatora. Ostateczną decyzję zawsze podejmuje człowiek.

## 7. Odbiorcy danych

- **Cloudflare** (hosting aplikacji, baza danych D1, przechowywanie zdjęć R2) – [lokalizacja danych: do ustawienia na UE (jurysdykcja EU)]; umowa powierzenia (DPA) Cloudflare [do zaakceptowania w panelu];
- **Expo / 650 Industries** (dostarczanie powiadomień push – tylko token urządzenia i treść powiadomienia bez danych wrażliwych); [ocenić transfer poza EOG i mechanizm, np. standardowe klauzule umowne / Data Privacy Framework];
- [w przyszłości: dostawca weryfikacji wieku, jeśli zostanie wdrożony];
- organy publiczne – wyłącznie gdy wymaga tego prawo.

Nie sprzedajemy danych i nie przekazujemy ich reklamodawcom.

## 8. Jak długo przechowujemy dane

- dane konta, profilu, odpowiedzi, wybory i rozmowy – do usunięcia konta;
- dane szczególnej kategorii – do usunięcia konta albo wycofania zgody (co nastąpi wcześniej);
- propozycje oczekujące na decyzję – wygasają po 7 dniach i są usuwane;
- zgłoszenia i decyzje moderacyjne – [okres do ustalenia, np. 12 miesięcy] od rozpatrzenia, w zakresie niezbędnym do ochrony użytkowników i obrony przed roszczeniami; po usunięciu konta osoby zgłaszającej jej identyfikator jest usuwany ze zgłoszenia;
- kopie zapasowe – [okres rotacji u dostawcy, do potwierdzenia];
- statystyka usunięć kont – bez danych osobowych.

## 9. Usunięcie konta i „Znaleźliśmy się”

Konto możesz trwale usunąć w Ustawieniach. Usuwamy wtedy profil, zdjęcia, odpowiedzi, wybory, rozmowy i zgody. Funkcja „Znaleźliśmy się” zapisuje tylko, że obie osoby potwierdziły przejście na inną aplikację (np. Instagram, Messenger) – nie usuwa kont i nie przekazuje nikomu danych kontaktowych.

## 10. Twoje prawa

Masz prawo do: dostępu do danych i ich kopii, sprostowania, usunięcia, ograniczenia przetwarzania, przenoszenia danych, sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie, wycofania zgody w dowolnym momencie oraz wniesienia skargi do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa). Wnioski: [adres e-mail].

## 11. Bezpieczeństwo

Stosujemy m.in.: szyfrowanie transmisji (TLS), szyfrowanie danych szczególnej kategorii w bazie, kontrolę dostępu na poziomie wierszy (Row Level Security), prywatne przechowywanie zdjęć z czasowo ważnymi linkami, logowanie bez haseł, przechowywanie sesji w bezpiecznym magazynie urządzenia, ograniczenie dostępu personelu (moderatorów) do niezbędnego minimum.

## 12. Osoby niepełnoletnie

Nexo jest wyłącznie dla osób, które ukończyły 18 lat. Konta osób niepełnoletnich usuwamy niezwłocznie po wykryciu lub zgłoszeniu.

## 13. Zmiany polityki

O istotnych zmianach poinformujemy w aplikacji. Jeśli zmiana będzie dotyczyć danych przetwarzanych na podstawie zgody, poprosimy o nią ponownie.

---

© 2026 Kacper Jarmuszczak, twórca aplikacji Nexo.
