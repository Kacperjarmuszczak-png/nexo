/**
 * Ekran „¡Es un match!” (3.12.2026, wariant I „Puls”): pokazuje go `MatchCelebrationHost` w głównym układzie,
 * nad wszystkimi ekranami. Wywołuje go ten ekran, na którym padło obopólne „tak” (Odkrywaj, Oczekujące).
 */
export interface MatchInfo { matchId: string; name: string; photoUrl: string | null; hue: number; seed?: string }

type Listener = (m: MatchInfo | null) => void;
const listeners = new Set<Listener>();

export function celebrateMatch(m: MatchInfo) {
  listeners.forEach((l) => l(m));
}
export function closeCelebration() {
  listeners.forEach((l) => l(null));
}
export function onCelebrate(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** Pozycja pigułki-wyspy w oknie – w niej „¡Es un match!”, a z kółka tuż obok wypada serce. */
export interface IslandRect { x: number; y: number; w: number; h: number }
type Measure = (cb: (r: IslandRect | null) => void) => void;
const islands: Measure[] = [];

/** `HeaderPill` zgłasza swoją pigułkę (ostatnio zamontowana = ta widoczna). */
export function registerIsland(m: Measure): () => void {
  islands.push(m);
  return () => {
    const i = islands.lastIndexOf(m);
    if (i >= 0) islands.splice(i, 1);
  };
}
export function measureIsland(cb: (r: IslandRect | null) => void) {
  const m = islands[islands.length - 1];
  if (!m) cb(null);
  else m(cb);
}
