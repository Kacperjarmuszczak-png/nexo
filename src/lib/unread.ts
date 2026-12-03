import { useEffect, useState } from 'react';
import { api } from './api';

/**
 * Licznik nieprzeczytanych przy zakładce „Czaty” (3.12.2026): suma `unread` ze wszystkich otwartych par
 * (wiadomości drugiej osoby po ostatnio przeczytanej; nowa, jeszcze nieotwarta para = 1).
 * Odświeża się przy zmianie ekranu, co 30 sekund i od razu po przeczytaniu rozmowy.
 */
let total = 0;
const subs = new Set<(n: number) => void>();

export async function refreshUnread(): Promise<void> {
  try {
    const list = await api.listSparks();
    total = list.filter((s) => s.status === 'active').reduce((sum, s) => sum + (s.unread ?? 0), 0);
    subs.forEach((f) => f(total));
  } catch {
    // brak sieci albo wylogowanie – licznik zostaje, jaki był
  }
}

/** Rozmowa przeczytana do końca: zapis na serwerze i odświeżenie licznika. */
export function markChatRead(matchId: string): void {
  api.markRead(matchId).then(refreshUnread).catch(() => undefined);
}

export function useUnread(): number {
  const [n, setN] = useState(total);
  useEffect(() => {
    subs.add(setN);
    const id = setInterval(refreshUnread, 30_000);
    return () => {
      subs.delete(setN);
      clearInterval(id);
    };
  }, []);
  return n;
}

/** Na zakładce: „9+” zamiast większych liczb. */
export const unreadLabel = (n: number) => (n > 9 ? '9+' : String(n));
