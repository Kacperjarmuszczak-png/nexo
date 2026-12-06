/**
 * Nawigacja bez nawarstwiania ekranów (30.11.2026). Zasady:
 * - sekcje główne (Odkrywaj, Oczekujące, Czaty, Ty, Podobieństwo) – czyścimy stos (czat, profil, menu) i przechodzimy
 *   w miejscu; „wstecz” nie przechodzi potem przez wszystkie wcześniej otwarte ekrany,
 * - ekrany menu (gust, granice, ustawienia…) – z innego ekranu menu zamiana, inaczej nowy ekran nad bieżącym,
 * - czat – jeśli jest już w stosie (np. czat → profil), wracamy do niego zamiast otwierać drugi raz.
 */
import { router, type Href } from 'expo-router';

const MAIN = ['/discover', '/pending', '/sparks', '/me', '/results'];

const isMain = (path: string) => MAIN.includes(path);
const isMenu = (path: string) => path.startsWith('/menu/');

/**
 * Animacja wyjścia z ekranu (6.12.2026, z nagrania właściciela): ekran z kółkiem ✓ przy wyspie chowa je tą samą
 * animacją co przy wejściu, tylko w drugą stronę – dopiero potem zmienia się ekran. Rejestruje ją `HeaderPill`
 * widocznego ekranu; `leaveThen` uruchamia ją (jeśli jest) i potem przejście.
 */
let leaveHook: ((done: () => void) => void) | null = null;
export function setLeaveAnimation(fn: (done: () => void) => void): () => void {
  leaveHook = fn;
  return () => {
    if (leaveHook === fn) leaveHook = null;
  };
}
export function leaveThen(go: () => void) {
  const hook = leaveHook;
  if (!hook) {
    go();
    return;
  }
  leaveHook = null;
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    go();
  };
  hook(once);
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
    if (router.canGoBack()) router.back();
    else router.replace(href as Href);
  });
}
