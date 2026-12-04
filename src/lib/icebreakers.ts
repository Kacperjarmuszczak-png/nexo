import { t } from '../i18n';
import type { Card } from './api';

/**
 * Podpowiedzi pierwszej wiadomości (4.12.2026): 2–3 propozycje w pustej rozmowie, z tego, co para ma wspólnego
 * (zainteresowania, miasto, dystans do siebie i podejście do konfliktów z quizu, opis). Dotknięcie wpisuje tekst do pola – wysyła się dopiero „Wyślij”.
 * Teksty bez form zależnych od płci (lubisz, opowiesz, masz), żeby pasowały do każdego.
 */

/** Pytania do konkretnych zainteresowań; pozostałe dostają ogólne pytanie z nazwą zainteresowania. */
function tagLine(tag: string): string {
  switch (tag) {
    case 'góry': return t('Też lubisz góry? Gdzie było ostatnio najpiękniej?');
    case 'morze': return t('Morze to też Twoje miejsce? Które wybrzeże najbardziej lubisz?');
    case 'podróże': return t('Która podróż najbardziej zapadła Ci w pamięć?');
    case 'książki': return t('Jaką książkę ostatnio polecasz?');
    case 'kino': case 'seriale': return t('Co ostatnio oglądasz? Szukam czegoś dobrego na wieczór.');
    case 'kawa': return t('Jaką kawę pijesz i gdzie jest najlepsza w okolicy?');
    case 'psy': return t('Masz psa? Jak się wabi?');
    case 'koty': return t('Masz kota? Jak się wabi?');
    case 'gotowanie': case 'pieczenie': return t('Jakie danie wychodzi Ci najlepiej?');
    case 'koncerty': case 'muzyka na żywo': case 'festiwale': return t('Jaki koncert był dla Ciebie najlepszy?');
    case 'gry planszowe': return t('Jaka jest Twoja ulubiona planszówka? Szukam kogoś do grania.');
    case 'gry wideo': return t('W co ostatnio grasz?');
    case 'bieganie': case 'rower': return t('Masz ulubioną trasę? Chętnie poznam nową.');
    default: return t('Oboje mamy „{tag}” w zainteresowaniach – co Cię w tym najbardziej wciąga?', { tag: t(tag) });
  }
}

/** Ziarno z identyfikatora rozmowy – każda para widzi swój zestaw, ten sam przy każdym otwarciu. */
function seedOf(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function icebreakers(card: Card | null, myCity: string | null | undefined, seed: string, max = 3): string[] {
  const out: string[] = [];
  const h = seedOf(seed);
  const tags = card?.sharedTags ?? [];
  if (tags.length) out.push(tagLine(tags[h % tags.length]));
  if (card?.city && myCity && card.city.trim().toLowerCase() === myCity.trim().toLowerCase()) {
    out.push(t('Widzę, że oboje jesteśmy z okolicy. Masz ulubione miejsce na spacer albo kawę?'));
  }
  if ((card?.breakdown?.humor ?? 0) >= 75) out.push(t('Podobno mamy podobne poczucie humoru. Co Cię ostatnio rozbawiło?'));
  else if ((card?.breakdown?.rozmowa ?? 0) >= 75) out.push(t('Nexo twierdzi, że łatwo się dogadamy. O czym możesz gadać godzinami?'));
  if (card?.bio) out.push(t('Twój opis mnie zaciekawił – opowiesz coś więcej?'));
  if (tags.length > 1) out.push(tagLine(tags[(h + 1) % tags.length]));
  const general = [
    t('Hej! Jak minął Ci dzień?'),
    t('Jak wygląda Twój idealny wolny dzień?'),
    t('Co dobrego wydarzyło się u Ciebie w tym tygodniu?'),
  ];
  for (let i = 0; i < general.length; i++) out.push(general[(h + i) % general.length]);
  return [...new Set(out)].slice(0, max);
}
