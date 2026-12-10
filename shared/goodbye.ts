/**
 * „Zakończ z szacunkiem” (10.12.2026): zamiast znikać bez słowa – jedna życzliwa wiadomość i rozmowa zamyka się u obu osób.
 * Teksty bez form zależnych od płci. Własne pożegnanie najwyżej GOODBYE_LEN znaków.
 */
export const GOODBYES: readonly string[] = [
  'Dzięki za rozmowę! Nie czuję, że to jest to, ale życzę Ci powodzenia. 🙂',
  'Miło było pogadać. Myślę, że do siebie nie pasujemy – trzymam kciuki, żeby Ci się udało!',
  'Dzięki za Twój czas. Na razie chcę skupić się na czymś innym. Wszystkiego dobrego!',
];
export const GOODBYE_LEN = 300;
/** Po tylu dniach czekania na Twoją odpowiedź rozmowa podpowiada: odpisz albo zakończ z szacunkiem; to też „znikanie” w znaczku. */
export const GHOST_DAYS = 7;
