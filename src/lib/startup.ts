/**
 * Start aplikacji bez wskakiwania (7.12.2026, z nagrania właściciela: czarny ekran, samo tło, potem osobno wyspa,
 * pasek zakładek i karta). Nad całą aplikacją leży kopia tła (`StartCurtain`), która gaśnie raz – gdy pierwszy ekran
 * jest gotowy: `Screen` zgłasza pokazanie (`screenShown`), a ekran czekający na dane (Odkrywaj) wstrzymuje start
 * (`holdStart`) do chwili, gdy ma co pokazać. Najpóźniej po `START_MAX_MS` zasłona gaśnie i tak.
 */
export const START_MAX_MS = 2200;

let holds = 0;
let shown = false;
let released = false;
let check: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function release() {
  if (released) return;
  released = true;
  listeners.forEach((l) => l());
  listeners.clear();
}

function maybeRelease() {
  if (released || !shown || holds > 0) return;
  if (check) clearTimeout(check);
  // Chwila zapasu: efekty ekranu (np. wstrzymanie w Odkrywaj) uruchamiają się zaraz po zgłoszeniu.
  check = setTimeout(() => {
    check = null;
    if (!released && holds === 0) release();
  }, 60);
}

export function startReleased(): boolean {
  return released;
}

export function onStartRelease(fn: () => void): () => void {
  if (released) {
    fn();
    return () => undefined;
  }
  listeners.add(fn);
  setTimeout(release, START_MAX_MS);
  return () => listeners.delete(fn);
}

/** Ekran się pokazał (wywołuje `Screen`). */
export function screenShown() {
  shown = true;
  maybeRelease();
}

/** Wstrzymuje zniknięcie zasłony; zwraca funkcję zwalniającą (wywołanie więcej niż raz nic nie robi). */
export function holdStart(): () => void {
  if (released) return () => undefined;
  holds += 1;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds -= 1;
    maybeRelease();
  };
}
