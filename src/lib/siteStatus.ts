/** Strona wyłączona przez programistę: klient API zgłasza tu odpowiedź NEXO_OFFLINE, główny układ pokazuje ekran pożegnania. */
type Listener = (offline: boolean) => void;
const listeners = new Set<Listener>();

export function reportSiteOffline(offline: boolean) {
  listeners.forEach((cb) => cb(offline));
}

export function onSiteOffline(cb: Listener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
