import { useEffect, useState } from 'react';
import { api } from './api';
import type { LiveStatus, Spark } from './api/types';
import type { IslandPill } from '../../shared/island';
import { t } from '../i18n';

/**
 * Wyspa na żywo (10.12.2026): zamknięta pigułka pokazuje, co się teraz dzieje – „Szymon pisze…”, „Randka dziś o 19:00”,
 * „Jak poszło spotkanie?”, „+2 w Oczekujących”. Stan z `/api/na-zywo`, odpytywany co `POLL_MS`, gdy strona jest widoczna
 * i ktoś patrzy na wyspę (zalogowany, po rejestracji). Kolejność ważności: pisze > pytanie po randce > randka > Oczekujące.
 */
export const POLL_MS = 8000;
const SEEN_KEY = 'nexo-oczekujace-widziane';

export interface LiveItem {
  kind: 'typing' | 'ask' | 'date' | 'pending' | 'chat' | 'type';
  /** Pełny tekst (otwarta wyspa). */
  label: string;
  /** Krótko – w zamkniętej pigułce jest miejsce na kilkanaście znaków. */
  short: string;
  /** Podpis w otwartej wyspie. */
  hint: string;
  icon: 'chat' | 'heart' | 'list';
  /** Dokąd prowadzi dotknięcie. */
  href: string;
}

let status: LiveStatus | null = null;
const subs = new Set<(s: LiveStatus | null) => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function storage(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

function seenPending(): number {
  return Number(storage()?.getItem(SEEN_KEY) ?? 0) || 0;
}

/** Ekran Oczekujących widziany – osoby, które teraz czekają, nie są już „nowe”. */
export function markPendingSeen(n: number): void {
  try {
    storage()?.setItem(SEEN_KEY, String(n));
  } catch {
    // bez znaczenia
  }
  if (status) subs.forEach((f) => f({ ...status! }));
}

const visible = () => (globalThis as { document?: Document }).document?.visibilityState !== 'hidden';

export async function refreshLive(): Promise<void> {
  if (!visible()) return;
  try {
    status = await api.liveStatus();
    // Ktoś odpadł z Oczekujących (decyzja) – próg „widzianych” schodzi, żeby następna nowa osoba się pokazała.
    if (status.pending < seenPending()) markPendingSeen(status.pending);
    subs.forEach((f) => f(status));
  } catch {
    // brak sieci albo wylogowanie – wyspa zostaje zwykła
  }
}

export function useLiveStatus(active: boolean): LiveStatus | null {
  const [s, setS] = useState(status);
  useEffect(() => {
    if (!active) return undefined;
    subs.add(setS);
    if (!timer) {
      refreshLive();
      timer = setInterval(refreshLive, POLL_MS);
    }
    return () => {
      subs.delete(setS);
      if (!subs.size && timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  }, [active]);
  return active ? s : null;
}

const hhmm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
/** Skróty dni tygodnia (getDay: 0 = niedziela) – randka dalej niż jutro. */
export const WEEKDAYS = ['nd', 'pon', 'wt', 'śr', 'czw', 'pt', 'sob'] as const;
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Randka z tej rozmowy – wiersz w otwartej wyspie czatu (10.12.2026). */
export function chatDateItem(s: LiveStatus | null, pathname: string, now = new Date()): LiveItem | null {
  if (!s?.date || pathname !== `/spark/${s.date.matchId}`) return null;
  return liveItem({ typing: null, date: s.date, pending: 0 }, pathname, now);
}

/** Najważniejsza rzecz do pokazania (albo nic). `pathname` – otwarta rozmowa nie pokazuje własnego „pisze…”. */
export function liveItem(s: LiveStatus | null, pathname: string, now = new Date()): LiveItem | null {
  if (!s) return null;
  if (s.typing && pathname !== `/spark/${s.typing.matchId}`) {
    const label = t('{name} pisze…', { name: s.typing.name });
    return { kind: 'typing', label, short: label, hint: t('Otwórz rozmowę'), icon: 'chat', href: `/spark/${s.typing.matchId}` };
  }
  if (s.date) {
    const at = new Date(s.date.at);
    const href = `/spark/${s.date.matchId}`;
    if (s.date.ask) return { kind: 'ask', label: t('Jak poszło spotkanie?'), short: t('Jak poszło?'), hint: t('Daj znać, że wszystko w porządku · {name}', { name: s.date.name }), icon: 'heart', href };
    const tomorrow = new Date(now.getTime() + 864e5);
    const label = at.getTime() <= now.getTime()
      ? t('Miłej randki! ✨')
      : dayKey(at) === dayKey(now)
        ? t('Dziś randka {time}', { time: hhmm(at) })
        : dayKey(at) === dayKey(tomorrow)
          ? t('Jutro randka {time}', { time: hhmm(at) })
          : t('Randka {day} {time}', { day: t(WEEKDAYS[at.getDay()]), time: hhmm(at) });
    const soon = dayKey(at) === dayKey(now) || dayKey(at) === dayKey(tomorrow);
    const short = at.getTime() <= now.getTime() ? label : soon ? t('Randka · {time}', { time: hhmm(at) }) : t('Randka · {day} {time}', { day: t(WEEKDAYS[at.getDay()]), time: hhmm(at) });
    return { kind: 'date', label, short, hint: `${s.date.name} · ${s.date.place}`, icon: 'heart', href };
  }
  const fresh = s.pending - seenPending();
  if (fresh > 0 && pathname !== '/pending') {
    return { kind: 'pending', label: t('+{n} w Oczekujących', { n: fresh }), short: t('Nowe: +{n}', { n: fresh }), hint: t('Nowe osoby czekają na Twoją decyzję'), icon: 'list', href: '/pending' };
  }
  return null;
}

/**
 * Zamknięta pigułka według wyboru osoby (13.12.2026, własna wyspa): `live` jak dotąd, `screen` zawsze nazwa ekranu,
 * `pending` – ile osób czeka w Oczekujących, `chat` – ostatnia rozmowa, `date` – najbliższa randka, `type` – ile Nexo zna Twój typ.
 * null = pigułka pokazuje nazwę ekranu.
 */
export function pillItem(mode: IslandPill, s: LiveStatus | null, pathname: string, extra: { pct: number; lastChat: Spark | null }, now = new Date()): LiveItem | null {
  switch (mode) {
    case 'screen':
      return null;
    case 'pending': {
      const n = s?.pending ?? 0;
      if (!n || pathname === '/pending') return null;
      const label = t('Oczekujące: {n}', { n });
      return { kind: 'pending', label, short: label, hint: t('Nowe osoby czekają na Twoją decyzję'), icon: 'list', href: '/pending' };
    }
    case 'chat': {
      const c = extra.lastChat;
      if (!c || pathname === `/spark/${c.matchId}`) return null;
      const short = c.unread ? `${c.name} · ${c.unread > 9 ? '9+' : c.unread}` : c.name;
      return { kind: 'chat', label: t('Ostatnia rozmowa: {name}', { name: c.name }), short, hint: t('Otwórz rozmowę'), icon: 'chat', href: `/spark/${c.matchId}` };
    }
    case 'date':
      return s?.date ? liveItem({ typing: null, date: s.date, pending: 0 }, pathname, now) : null;
    case 'type': {
      const label = t('Twój typ · {pct}%', { pct: extra.pct });
      return { kind: 'type', label, short: label, hint: t('Twój gust'), icon: 'heart', href: '/menu/gust' };
    }
    default:
      return liveItem(s, pathname, now);
  }
}

/** Pulsująca kropka tylko przy rzeczach „na żywo” (nie przy procencie typu ani nazwie rozmowy bez nowych wiadomości). */
export const pillDot = (item: LiveItem | null) => !!item && item.kind !== 'type' && item.kind !== 'chat';
