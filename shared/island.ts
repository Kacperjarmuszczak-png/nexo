/**
 * Własna wyspa (13.12.2026, prośba właściciela – wariant 6 z artefaktu „Nexo – własna wyspa (1–5)”: wygląd 5 „Przeciągnij z szuflady”,
 * wybór zamkniętej pigułki z 3, otwarta wyspa jak w 2). Każdy wybiera kafelki w otwartej wyspie (do `ISLAND_MAX`, w swojej kolejności)
 * i to, co pokazuje zamknięta pigułka. Zapis na koncie (`profiles.island`), wspólny dla aplikacji, demo i serwera.
 */
// Bez „Zgłoś błąd”, „Weryfikacji” i „Zdjęć” (13.12.2026, prośba właściciela – zgłoszenie błędu i tak jest zawsze w otwartej wyspie); zapisane wcześniej znikają w `cleanIsland`.
// „Liquid Glass” (14.12.2026) – własne ustawienia szkła, kafelek do dodania jak pozostałe.
export const ISLAND_TILES = ['odkrywaj', 'oczekujace', 'czaty', 'gust', 'ustawienia', 'ty', 'pytania', 'informacje', 'szklo'] as const;
export type IslandTile = (typeof ISLAND_TILES)[number];

/** Co pokazuje zamknięta pigułka. `live` – jak dotąd: pisze / randka / nowe w Oczekujących, inaczej nazwa ekranu. */
export const ISLAND_PILLS = ['live', 'screen', 'pending', 'chat', 'date', 'type'] as const;
export type IslandPill = (typeof ISLAND_PILLS)[number];

/**
 * Bańki obok pigułki (13.12.2026, prośba właściciela – opcja 6 z artefaktu „Nexo – kółka obok wyspy (1–5)”): jedna albo dwie kule (`ball`)
 * albo jeden zaokrąglony prostokąt – dwie połączone pigułki (`capsule`) z jedną albo dwiema funkcjami (zamiast dwóch prostokątów, tego samego dnia).
 */
export const BUBBLE_KEYS = ['typ', 'oczek', 'nowe', 'randka', 'odlicz'] as const;
export type BubbleKey = (typeof BUBBLE_KEYS)[number];
export const BUBBLE_SHAPES = ['ball', 'capsule'] as const;
export type BubbleShape = (typeof BUBBLE_SHAPES)[number];
export interface IslandBubbles { shape: BubbleShape; items: BubbleKey[] }

export interface IslandPrefs { tiles: IslandTile[]; pill: IslandPill; bubbles: IslandBubbles }

export const ISLAND_MAX = 8;
/** Domyślnie – tak jak wyspa wyglądała przed 13.12.2026. */
export const DEFAULT_BUBBLES: IslandBubbles = { shape: 'ball', items: ['typ'] };
export const DEFAULT_ISLAND: IslandPrefs = { tiles: ['odkrywaj', 'oczekujace', 'gust', 'ustawienia'], pill: 'live', bubbles: DEFAULT_BUBBLES };

/** Bańki: znany kształt, 1–2 znane funkcje bez powtórzeń (puste – domyślne kółko „Twój typ”). */
export function cleanBubbles(raw: unknown): IslandBubbles {
  const r = raw && typeof raw === 'object' ? (raw as { shape?: unknown; items?: unknown }) : {};
  const shape = typeof r.shape === 'string' && (BUBBLE_SHAPES as readonly string[]).includes(r.shape) ? (r.shape as BubbleShape) : DEFAULT_BUBBLES.shape;
  const items: BubbleKey[] = [];
  if (Array.isArray(r.items)) {
    for (const x of r.items) {
      if (typeof x === 'string' && (BUBBLE_KEYS as readonly string[]).includes(x) && !items.includes(x as BubbleKey)) items.push(x as BubbleKey);
      if (items.length >= 2) break;
    }
  }
  return { shape, items: items.length ? items : [...DEFAULT_BUBBLES.items] };
}

/** Czyści dowolne dane (z sieci, z bazy): znane kafelki bez powtórzeń, najwyżej `ISLAND_MAX`, znany tryb pigułki. */
export function cleanIsland(raw: unknown): IslandPrefs {
  const r = raw && typeof raw === 'object' ? (raw as { tiles?: unknown; pill?: unknown; bubbles?: unknown }) : {};
  const tiles: IslandTile[] = [];
  if (Array.isArray(r.tiles)) {
    for (const x of r.tiles) {
      if (typeof x === 'string' && (ISLAND_TILES as readonly string[]).includes(x) && !tiles.includes(x as IslandTile)) tiles.push(x as IslandTile);
      if (tiles.length >= ISLAND_MAX) break;
    }
  }
  const pill = typeof r.pill === 'string' && (ISLAND_PILLS as readonly string[]).includes(r.pill) ? (r.pill as IslandPill) : DEFAULT_ISLAND.pill;
  return { tiles: Array.isArray(r.tiles) ? tiles : [...DEFAULT_ISLAND.tiles], pill, bubbles: cleanBubbles(r.bubbles) };
}
