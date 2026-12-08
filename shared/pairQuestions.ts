/**
 * Pytanie dnia dla pary (8.12.2026): jedno lekkie pytanie dziennie w każdej rozmowie, po 4 odpowiedzi.
 * Odpowiedź drugiej osoby widać dopiero po własnej. Teksty po polsku – aplikacja tłumaczy je przy wyświetlaniu (t()).
 * Formy bez rodzaju (tak jak podpowiedzi pierwszej wiadomości).
 */
export interface PairQuestion { question: string; options: readonly [string, string, string, string] }

export const PAIR_QUESTIONS: readonly PairQuestion[] = [
  { question: 'Idealny pierwszy wieczór razem?', options: ['Kolacja w małej knajpce', 'Nocny spacer po mieście', 'Koncert albo klub', 'Film pod kocem'] },
  { question: 'Bez czego nie ruszasz się na wakacje?', options: ['Książka', 'Słuchawki i playlista', 'Aparat', 'Wygodne buty'] },
  { question: 'Idealny poranek to…', options: ['Wcześnie wstać i pobiegać', 'Spać do południa', 'Długie śniadanie', 'Kawa i cisza'] },
  { question: 'Co Cię najbardziej rozśmiesza?', options: ['Absurdalne memy', 'Sarkazm', 'Wpadki z życia', 'Dobry stand-up'] },
  { question: 'Wymarzona podróż?', options: ['Góry i schronisko', 'Ciepła plaża', 'Wielkie miasto', 'Podróż autem bez planu'] },
  { question: 'Deszczowa niedziela – co robisz?', options: ['Serial od rana', 'Gotuję coś nowego', 'Kawiarnia z książką', 'I tak wychodzę na dwór'] },
  { question: 'Twoja supermoc w związku?', options: ['Słucham', 'Rozśmieszam', 'Organizuję', 'Pocieszam'] },
  { question: 'Pies czy kot?', options: ['Pies', 'Kot', 'Oba!', 'Raczej rybki'] },
  { question: 'Najlepszy prezent to…', options: ['Coś zrobione samodzielnie', 'Wspólne przeżycie', 'Coś praktycznego', 'Niespodzianka bez okazji'] },
  { question: 'Ostatni kawałek pizzy – co robisz?', options: ['Dzielę na pół', 'Oddaję', 'Walczę do końca', 'Zamawiam drugą pizzę'] },
  { question: 'Muzyka w aucie?', options: ['Ja wybieram', 'Ty wybierasz', 'Na zmianę', 'Podcast zamiast muzyki'] },
  { question: 'Najlepsza pora na randkę?', options: ['Śniadanie', 'Popołudnie', 'Wieczór', 'Środek nocy'] },
  { question: 'Co Cię najbardziej ujmuje u drugiej osoby?', options: ['Poczucie humoru', 'Szczerość', 'Ciekawość świata', 'Spokój'] },
  { question: 'Gotujesz czy zamawiasz?', options: ['Gotuję z pasją', 'Gotuję z konieczności', 'Zamawiam', 'Zależy od humoru'] },
  { question: 'Wolny weekend to…', options: ['Las i cisza', 'Miasto i wydarzenia', 'Jezioro', 'Kanapa, nigdzie nie jadę'] },
  { question: 'Jak okazujesz sympatię?', options: ['Słowami', 'Drobnymi gestami', 'Wspólnym czasem', 'Przytulaniem'] },
  { question: 'Ulubiona pora roku?', options: ['Wiosna', 'Lato', 'Jesień', 'Zima'] },
  { question: 'Na imprezie jesteś…', options: ['Duszą towarzystwa', 'W kuchni na długich rozmowach', 'Na parkiecie', 'Pierwszą osobą, która wychodzi'] },
  { question: 'Wygrana w lotto – pierwszy plan?', options: ['Podróż dookoła świata', 'Dom z ogrodem', 'Pomoc bliskim', 'Nic nie zmieniać'] },
  { question: 'Co wolisz dostać?', options: ['Długą wiadomość', 'Głosówkę', 'Zdjęcie', 'Spontaniczny telefon'] },
];

/** Dzień w Polsce (RRRR-MM-DD) – pytanie zmienia się o północy czasu polskiego. */
export function warsawDay(now: Date = new Date()): string {
  return now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });
}

/** Które pytanie dziś w tej rozmowie: każda para ma własną kolejność, a kolejne dni idą po kolei (bez powtórek przez 20 dni). */
export function pairQuestionIndex(matchId: string, day: string): number {
  let h = 2166136261;
  for (const ch of matchId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const days = Math.floor(Date.parse(`${day}T12:00:00Z`) / 864e5);
  return (h + days) % PAIR_QUESTIONS.length;
}
