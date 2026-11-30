/**
 * Gust: wygląd i styl życia (dodane 29.11.2026). Każda osoba może (nie musi) podać swoje cechy i to, co jej się
 * podoba. To nie są filtry – dopasowanie do gustu podnosi albo obniża wynik iskry i pokazuje się na karcie.
 */
export interface LookTrait {
  id: string;
  /** Krótka nazwa do karty („Oczy”). */
  label: string;
  /** Pytanie o siebie. */
  own: string;
  /** Pytanie o gust. */
  likes: string;
  options: readonly { id: string; label: string }[];
}

export const LOOK_TRAITS: readonly LookTrait[] = [
  { id: 'oczy', label: 'Oczy', own: 'Kolor Twoich oczu', likes: 'Jakie oczy Ci się podobają?', options: [
    { id: 'niebieskie', label: 'Niebieskie' }, { id: 'zielone', label: 'Zielone' }, { id: 'szare', label: 'Szare' },
    { id: 'piwne', label: 'Piwne' }, { id: 'brazowe', label: 'Brązowe' }] },
  { id: 'wlosy', label: 'Włosy', own: 'Kolor Twoich włosów', likes: 'Jaki kolor włosów Ci się podoba?', options: [
    { id: 'blond', label: 'Blond' }, { id: 'rude', label: 'Rude' }, { id: 'brazowe', label: 'Brązowe' },
    { id: 'czarne', label: 'Czarne' }, { id: 'farbowane', label: 'Kolorowe / farbowane' }] },
  { id: 'dlugosc', label: 'Długość włosów', own: 'Twoje włosy są…', likes: 'Jakie włosy lubisz?', options: [
    { id: 'bardzo_krotkie', label: 'Bardzo krótkie / brak' }, { id: 'krotkie', label: 'Krótkie' }, { id: 'srednie', label: 'Średnie' }, { id: 'dlugie', label: 'Długie' }] },
  { id: 'zarost', label: 'Zarost', own: 'Twój zarost', likes: 'Zarost u drugiej osoby', options: [
    { id: 'brak', label: 'Gładko' }, { id: 'lekki', label: 'Lekki zarost' }, { id: 'broda', label: 'Broda' }, { id: 'wasy', label: 'Wąsy' }] },
  { id: 'wzrost', label: 'Wzrost', own: 'Twój wzrost', likes: 'Jaki wzrost Ci się podoba?', options: [
    { id: 'niski', label: 'Do 165 cm' }, { id: 'sredni', label: '165–180 cm' }, { id: 'wysoki', label: 'Ponad 180 cm' }] },
  { id: 'sylwetka', label: 'Sylwetka', own: 'Twoja sylwetka', likes: 'Jaka sylwetka Ci się podoba?', options: [
    { id: 'szczupla', label: 'Szczupła' }, { id: 'wysportowana', label: 'Wysportowana' }, { id: 'przecietna', label: 'Przeciętna' }, { id: 'pelniejsza', label: 'Pełniejsza' }] },
  { id: 'okulary', label: 'Okulary', own: 'Nosisz okulary?', likes: 'Okulary u drugiej osoby', options: [
    { id: 'tak', label: 'Tak' }, { id: 'nie', label: 'Nie' }] },
  { id: 'tatuaze', label: 'Tatuaże', own: 'Masz tatuaże?', likes: 'Tatuaże u drugiej osoby', options: [
    { id: 'brak', label: 'Brak' }, { id: 'kilka', label: 'Kilka' }, { id: 'duzo', label: 'Dużo' }] },
  { id: 'kolczyki', label: 'Kolczyki', own: 'Masz kolczyki / piercing?', likes: 'Kolczyki i piercing u drugiej osoby', options: [
    { id: 'brak', label: 'Brak' }, { id: 'uszy', label: 'Tylko w uszach' }, { id: 'piercing', label: 'Piercing' }] },
  { id: 'styl', label: 'Styl ubierania', own: 'Twój styl ubierania', likes: 'Jaki styl Ci się podoba?', options: [
    { id: 'sportowy', label: 'Sportowy' }, { id: 'casual', label: 'Na luzie' }, { id: 'elegancki', label: 'Elegancki' }, { id: 'alternatywny', label: 'Alternatywny' }] },
  { id: 'palenie', label: 'Palenie', own: 'Palisz?', likes: 'Palenie u drugiej osoby', options: [
    { id: 'nie', label: 'Nie palę' }, { id: 'okazjonalnie', label: 'Okazjonalnie' }, { id: 'tak', label: 'Palę' }] },
  { id: 'alkohol', label: 'Alkohol', own: 'Pijesz alkohol?', likes: 'Alkohol u drugiej osoby', options: [
    { id: 'nie', label: 'Nie' }, { id: 'okazjonalnie', label: 'Okazjonalnie' }, { id: 'czesto', label: 'Często' }] },
  { id: 'sport', label: 'Sport', own: 'Jak często uprawiasz sport?', likes: 'Sport u drugiej osoby', options: [
    { id: 'rzadko', label: 'Rzadko' }, { id: 'czasem', label: 'Czasem' }, { id: 'regularnie', label: 'Regularnie' }] },
  { id: 'dzieci', label: 'Dzieci', own: 'Chcesz mieć dzieci?', likes: 'Druga osoba w sprawie dzieci', options: [
    { id: 'chce', label: 'Chcę' }, { id: 'nie_chce', label: 'Nie chcę' }, { id: 'nie_wiem', label: 'Jeszcze nie wiem' }] },
  { id: 'zwierzeta', label: 'Zwierzęta', own: 'Zwierzęta w Twoim życiu', likes: 'Zwierzęta u drugiej osoby', options: [
    { id: 'mam', label: 'Mam zwierzaka' }, { id: 'lubie', label: 'Nie mam, ale lubię' }, { id: 'nie_przepadam', label: 'Nie przepadam' }] },
];

/** Moje cechy: id cechy → id odpowiedzi. */
export type Looks = Record<string, string>;
/** Mój gust: id cechy → odpowiedzi, które mi się podobają (puste / brak = bez znaczenia). */
export type LookPrefs = Record<string, string[]>;

/** Jak duży wpływ ma gust na wynik w jedną stronę (gdy jest co porównać). */
export const LOOKS_WEIGHT = 0.25;

/** Usuwa nieznane cechy i odpowiedzi (dane z aplikacji). */
export function cleanLooks(raw: unknown): Looks {
  const out: Looks = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const t of LOOK_TRAITS) {
    const v = (raw as Record<string, unknown>)[t.id];
    if (typeof v === 'string' && t.options.some((o) => o.id === v)) out[t.id] = v;
  }
  return out;
}
export function cleanLookPrefs(raw: unknown): LookPrefs {
  const out: LookPrefs = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const t of LOOK_TRAITS) {
    const v = (raw as Record<string, unknown>)[t.id];
    if (!Array.isArray(v)) continue;
    const ok = [...new Set(v.filter((x): x is string => typeof x === 'string' && t.options.some((o) => o.id === x)))];
    // Zaznaczenie wszystkich odpowiedzi = „Bez znaczenia” – zapisujemy (to też odpowiedź i liczy się do wypełnienia gustu),
    // a przy porównaniu (looksFit) taka cecha nic nie zmienia.
    if (ok.length) out[t.id] = ok;
  }
  return out;
}

/**
 * Na ile osoba B pasuje do gustu osoby A: liczymy tylko cechy, przy których A ma gust, a B podała swoją odpowiedź.
 * fit = null, gdy nie ma czego porównać (wtedy gust nie zmienia wyniku).
 */
export function looksFit(prefs: LookPrefs | undefined, looks: Looks | undefined): { fit: number | null; matched: string[] } {
  if (!prefs || !looks) return { fit: null, matched: [] };
  let n = 0;
  const matched: string[] = [];
  for (const t of LOOK_TRAITS) {
    const want = prefs[t.id];
    const has = looks[t.id];
    // brak gustu albo „Bez znaczenia” (wszystkie odpowiedzi) – nie ma czego porównać
    if (!want?.length || want.length >= t.options.length || !has) continue;
    n++;
    if (want.includes(has)) matched.push(t.label);
  }
  return { fit: n ? matched.length / n : null, matched };
}

/** Ile procent „znajomości typu” może dać sam wypełniony gust (reszta rośnie z decyzji „Tak” / „Nie”). */
export const TASTE_CONFIDENCE_MAX = 0.45;

/**
 * Jak dobrze Nexo zna Twój gust z ekranu „Twój gust” (0..1). Bardziej liczy się to, co Ci się podoba (60%),
 * mniej – Twoje własne cechy (40%). Każda cecha z odpowiedzią coś dokłada.
 */
export function tasteCompleteness(looks: Looks | undefined, prefs: LookPrefs | undefined): number {
  const n = LOOK_TRAITS.length;
  let own = 0;
  let likes = 0;
  for (const t of LOOK_TRAITS) {
    if (looks?.[t.id]) own++;
    if (prefs?.[t.id]?.length) likes++;
  }
  return (0.4 * own + 0.6 * likes) / n;
}

/**
 * „Twój typ poznany w X%”: decyzje i gust razem. Gust sam daje najwyżej TASTE_CONFIDENCE_MAX,
 * decyzje dopełniają do 100% – wypełnienie gustu nigdy nie obniża wyniku.
 */
export function combinedConfidence(decisions: number, looks: Looks | undefined, prefs: LookPrefs | undefined): number {
  const taste = TASTE_CONFIDENCE_MAX * tasteCompleteness(looks, prefs);
  const c = 1 - (1 - Math.min(Math.max(decisions, 0), 1)) * (1 - taste);
  return Math.round(c * 100) / 100;
}

/**
 * „Twój typ” w menu i na zakładce „Ty”: to, co zaznaczono w guście (bez „Bez znaczenia”),
 * np. „Oczy: niebieskie, zielone”.
 */
export function tasteSummary(prefs: LookPrefs | undefined): string[] {
  const out: string[] = [];
  for (const t of LOOK_TRAITS) {
    const want = prefs?.[t.id];
    if (!want?.length || want.length >= t.options.length) continue;
    const names = t.options.filter((o) => want.includes(o.id)).map((o) => o.label.toLowerCase());
    out.push(`${t.label}: ${names.join(', ')}`);
  }
  return out;
}
