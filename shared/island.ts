/**
 * Własna wyspa (13.12.2026, prośba właściciela – wariant 6 z artefaktu „Nexo – własna wyspa (1–5)”: wygląd 5 „Przeciągnij z szuflady”,
 * wybór zamkniętej pigułki z 3, otwarta wyspa jak w 2). Każdy wybiera kafelki w otwartej wyspie (do `ISLAND_MAX`, w swojej kolejności)
 * i to, co pokazuje zamknięta pigułka. Zapis na koncie (`profiles.island`), wspólny dla aplikacji, demo i serwera.
 */
export const ISLAND_TILES = ['odkrywaj', 'oczekujace', 'czaty', 'gust', 'ustawienia', 'ty', 'zdjecia', 'pytania', 'weryfikacja', 'informacje', 'blad'] as const;
export type IslandTile = (typeof ISLAND_TILES)[number];

/** Co pokazuje zamknięta pigułka. `live` – jak dotąd: pisze / randka / nowe w Oczekujących, inaczej nazwa ekranu. */
export const ISLAND_PILLS = ['live', 'screen', 'pending', 'chat', 'date', 'type'] as const;
export type IslandPill = (typeof ISLAND_PILLS)[number];

export interface IslandPrefs { tiles: IslandTile[]; pill: IslandPill }

export const ISLAND_MAX = 8;
/** Domyślnie – tak jak wyspa wyglądała przed 13.12.2026. */
export const DEFAULT_ISLAND: IslandPrefs = { tiles: ['odkrywaj', 'oczekujace', 'gust', 'ustawienia'], pill: 'live' };

/** Czyści dowolne dane (z sieci, z bazy): znane kafelki bez powtórzeń, najwyżej `ISLAND_MAX`, znany tryb pigułki. */
export function cleanIsland(raw: unknown): IslandPrefs {
  const r = raw && typeof raw === 'object' ? (raw as { tiles?: unknown; pill?: unknown }) : {};
  const tiles: IslandTile[] = [];
  if (Array.isArray(r.tiles)) {
    for (const x of r.tiles) {
      if (typeof x === 'string' && (ISLAND_TILES as readonly string[]).includes(x) && !tiles.includes(x as IslandTile)) tiles.push(x as IslandTile);
      if (tiles.length >= ISLAND_MAX) break;
    }
  }
  const pill = typeof r.pill === 'string' && (ISLAND_PILLS as readonly string[]).includes(r.pill) ? (r.pill as IslandPill) : DEFAULT_ISLAND.pill;
  return { tiles: Array.isArray(r.tiles) ? tiles : [...DEFAULT_ISLAND.tiles], pill };
}
