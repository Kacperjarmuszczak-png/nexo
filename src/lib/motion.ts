/**
 * Animacje przejść między ekranami (7.12.2026, prośba właściciela: wchodzenie w czat, wychodzenie, zamykanie kart).
 * Na webie stos ekranów nie ma własnych animacji, więc treść ekranu (`Screen`) wjeżdża i wyjeżdża sama – tło
 * i wyspa zostają na miejscu, więc przejście wygląda jak jedna aplikacja, nie przeładowanie strony.
 *
 * Kierunek wynika z historii ekranów:
 * - zakładka (Odkrywaj, Oczekujące, Czaty, Ty) – treść lekko podnosi się z dołu i rozjaśnia,
 * - głębiej (czat, profil, menu) – wjeżdża z prawej,
 * - powrót do poprzedniego ekranu – wjeżdża z lewej, a zamykany wyjeżdża w prawo.
 * Przy „Ogranicz ruch” wszystko bez ruchu.
 */
import { AccessibilityInfo, Platform } from 'react-native';

export type EnterKind = 'tab' | 'push' | 'back' | 'none';

/**
 * Powrót wywołany przez aplikację (przycisk ‹, `backOr`). Powrót bez tej flagi to gest systemu (przesunięcie od krawędzi
 * na iPhonie, „wstecz” Androida) – system sam animuje przejście, więc nasza animacja nie dokłada drugiej (7.12.2026, z nagrania).
 */
let appBackAt = 0;
export function markAppBack() {
  appBackAt = Date.now();
}

const MAIN = ['/discover', '/pending', '/sparks', '/me'];

let reduce = false;
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  reduce = !!mq?.matches;
  mq?.addEventListener?.('change', (e) => { reduce = e.matches; });
} else {
  AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduce = v; }, () => undefined);
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => { reduce = v; });
}
/** Czy ograniczyć ruch (ustawienie systemu). */
export const reducedMotion = () => reduce;

/** Ostatnie ekrany – żeby odróżnić wejście głębiej od powrotu. */
const history: string[] = [];

/** Jak ma wjechać ekran, który właśnie się pokazuje (wywoływane raz przy każdym pokazaniu). */
export function enterKind(path: string): EnterKind {
  const prev = history[history.length - 1];
  if (prev === path) return 'tab'; // ten sam ekran (np. odświeżenie) – delikatnie
  const back = history[history.length - 2] === path;
  if (back) history.pop();
  else history.push(path);
  if (history.length > 30) history.splice(0, history.length - 30);
  const systemBack = back && Date.now() - appBackAt > 1500;
  if (MAIN.includes(path)) {
    // zakładka czyści stos – historia zaczyna się od niej
    history.splice(0, history.length, path);
  }
  if (systemBack) return 'none';
  if (back) return 'back';
  return MAIN.includes(path) ? 'tab' : 'push';
}

/** Kierunek wyjścia: „wstecz” = w prawo, przejście do zakładki = w dół z przygaszeniem. */
export type LeaveKind = 'back' | 'tab';
