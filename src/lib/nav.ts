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

/** Przejście do sekcji albo ekranu menu z dowolnego miejsca (wyspa, przyciski). */
export function goTo(href: string, currentPath: string) {
  if (href === currentPath) return;
  if (isMain(href)) {
    if (router.canDismiss()) router.dismissAll();
    router.replace(href as Href);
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
  if (router.canGoBack()) router.back();
  else router.replace(href as Href);
}
