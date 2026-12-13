import { useEffect, useState } from 'react';
import { DEFAULT_ISLAND, cleanIsland, type BubbleKey, type IslandPill, type IslandPrefs, type IslandTile } from '../../shared/island';
import type { IconName } from '../components/Icon';
import { api } from './api';
import { useSession } from './session';

/**
 * Własna wyspa (13.12.2026, wariant 6): kafelki do wyboru i tryby zamkniętej pigułki. Ustawienie z konta (`me.island`),
 * zmiana od razu widoczna (pamięć w module), zapis w tle przez `/api/wyspa`.
 */
export interface TileDef { key: IslandTile; icon: IconName; title: string; subtitle: string; href: string }

export const TILE_DEFS: Record<IslandTile, TileDef> = {
  odkrywaj: { key: 'odkrywaj', icon: 'card', title: 'Odkrywaj', subtitle: 'Osoby, które mają podobnie', href: '/discover' },
  oczekujace: { key: 'oczekujace', icon: 'list', title: 'Oczekujące', subtitle: 'Do zatwierdzenia', href: '/pending' },
  czaty: { key: 'czaty', icon: 'chat', title: 'Czaty', subtitle: 'Twoje rozmowy', href: '/sparks' },
  gust: { key: 'gust', icon: 'heart', title: 'Twój gust', subtitle: 'Kogo szukasz, wygląd i styl życia', href: '/menu/gust' },
  ustawienia: { key: 'ustawienia', icon: 'settings', title: 'Ustawienia', subtitle: 'Konto, powiadomienia i zgody', href: '/menu/settings' },
  ty: { key: 'ty', icon: 'person', title: 'Ty', subtitle: 'Twój profil i typ', href: '/me' },
  zdjecia: { key: 'zdjecia', icon: 'camera', title: 'Zdjęcia', subtitle: 'Twoje zdjęcia w profilu', href: '/menu/zdjecia' },
  pytania: { key: 'pytania', icon: 'bulb', title: 'Pytania', subtitle: 'Pytania w profilu', href: '/menu/pytania' },
  weryfikacja: { key: 'weryfikacja', icon: 'shield', title: 'Weryfikacja', subtitle: 'Weryfikacja zdjęcia', href: '/menu/weryfikacja' },
  informacje: { key: 'informacje', icon: 'info', title: 'Informacje', subtitle: 'Jak działa Nexo', href: '/menu/informacje' },
  blad: { key: 'blad', icon: 'bug', title: 'Zgłoś błąd', subtitle: 'Opisz, co nie działa', href: '/menu/feedback' },
};

/** Tryby zamkniętej pigułki – kolejność jak w edytorze. */
export const PILL_LABELS: Record<IslandPill, string> = {
  live: 'Na żywo',
  screen: 'Nazwa ekranu',
  pending: 'Oczekujące',
  chat: 'Ostatnia rozmowa',
  date: 'Randka',
  type: 'Twój typ',
};

/** Funkcje baniek obok pigułki (opcja 6) – kolejność jak w edytorze. */
export const BUBBLE_LABELS: Record<BubbleKey, string> = {
  typ: 'Twój typ',
  oczek: 'Oczekujące',
  nowe: 'Nowe wiadomości',
  randka: 'Randka',
  ver: 'Weryfikacja',
  odlicz: 'Odliczanie',
};

let local: IslandPrefs | null = null;
/** Czyja jest lokalna zmiana – po wylogowaniu i wejściu na inne konto nie przechodzi dalej. */
let localFor: string | null = null;
const subs = new Set<(p: IslandPrefs | null) => void>();

/** Ułożenie wyspy: ostatnia zmiana na tym urządzeniu, inaczej z konta, inaczej domyślne. */
export function useIsland(): IslandPrefs {
  const { me } = useSession();
  const [mine, setMine] = useState(local);
  useEffect(() => {
    subs.add(setMine);
    return () => {
      subs.delete(setMine);
    };
  }, []);
  const own = mine && localFor === (me?.id ?? null) ? mine : null;
  return own ?? (me?.island ? cleanIsland(me.island) : DEFAULT_ISLAND);
}

/** Zapis: od razu na ekranie, potem na koncie (przy błędzie sieci zostaje na urządzeniu do następnego wejścia). */
export async function saveIsland(prefs: IslandPrefs, userId: string | null): Promise<void> {
  local = cleanIsland(prefs);
  localFor = userId;
  subs.forEach((f) => f(local));
  try {
    await api.saveIsland(local);
  } catch {
    // brak sieci – wyspa i tak już wygląda po nowemu
  }
}
