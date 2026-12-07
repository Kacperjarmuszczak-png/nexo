/**
 * Nawigacja bez nawarstwiania ekranów (30.11.2026). Zasady:
 * - sekcje główne (Odkrywaj, Oczekujące, Czaty, Ty) – czyścimy stos (czat, profil, menu) i przechodzimy
 *   w miejscu; „wstecz” nie przechodzi potem przez wszystkie wcześniej otwarte ekrany,
 * - ekrany menu (gust, granice, ustawienia…) – z innego ekranu menu zamiana, inaczej nowy ekran nad bieżącym,
 * - czat – jeśli jest już w stosie (np. czat → profil), wracamy do niego zamiast otwierać drugi raz.
 */
import { router, type Href } from 'expo-router';
import { markAppBack, type LeaveKind } from './motion';

const MAIN = ['/discover', '/pending', '/sparks', '/me'];

const isMain = (path: string) => MAIN.includes(path);
const isMenu = (path: string) => path.startsWith('/menu/');

/**
 * Animacja wyjścia z ekranu (6.12.2026, z nagrania właściciela): ekran z kółkiem ✓ przy wyspie chowa je tą samą
 * animacją co przy wejściu, tylko w drugą stronę – dopiero potem zmienia się ekran. Rejestruje ją `HeaderPill`
 * widocznego ekranu; `leaveThen` uruchamia ją (jeśli jest) i potem przejście.
 */
/** `span` – czas najdłuższej zarejestrowanej animacji wyjścia (ms), żeby krótsze mogły skończyć się razem z nią. */
type LeaveHook = (done: () => void, kind: LeaveKind, span: number) => void;
const leaveHooks = new Set<LeaveHook>();
const leaveSpans = new Map<LeaveHook, number>();
/**
 * Rejestruje animację wyjścia widocznego ekranu (wyspa z ✓, od 7.12.2026 też treść ekranu – `Screen`).
 * `leaveThen` uruchamia wszystkie naraz i przechodzi, gdy skończy się najdłuższa.
 */
export function setLeaveAnimation(fn: LeaveHook, ms = 0): () => void {
  leaveHooks.add(fn);
  leaveSpans.set(fn, ms);
  return () => {
    leaveHooks.delete(fn);
    leaveSpans.delete(fn);
  };
}
export function leaveThen(go: () => void, kind: LeaveKind = 'tab') {
  const hooks = [...leaveHooks];
  const span = Math.max(0, ...hooks.map((h) => leaveSpans.get(h) ?? 0));
  leaveHooks.clear();
  leaveSpans.clear();
  if (!hooks.length) {
    go();
    return;
  }
  let left = hooks.length;
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    go();
  };
  for (const h of hooks) h(() => { if (--left <= 0) once(); }, kind, span);
  setTimeout(once, 1100); // zapas, gdyby animacja nie zgłosiła końca
}

/** Przejście do sekcji albo ekranu menu z dowolnego miejsca (wyspa, przyciski). */
export function goTo(href: string, currentPath: string) {
  if (href === currentPath) return;
  if (isMain(href)) {
    leaveThen(() => {
      if (router.canDismiss()) router.dismissAll();
      router.replace(href as Href);
    });
    return;
  }
  if (isMenu(href) && isMenu(currentPath)) {
    router.replace(href as Href);
    return;
  }
  router.push(href as Href);
}

/** Rozmowa: powrót do już otwartej (np. z profilu otwartego w czacie) albo zamiana bieżącego ekranu na nią. */
export function openChat(matchId: string) {
  router.dismissTo({ pathname: '/spark/[matchId]', params: { matchId } });
}

/** Wstecz, a gdy nie ma dokąd – do sekcji (np. strona otwarta wprost z linku). */
export function backOr(href: string) {
  leaveThen(() => {
    markAppBack();
    if (router.canGoBack()) router.back();
    else router.replace(href as Href);
  }, 'back');
}
