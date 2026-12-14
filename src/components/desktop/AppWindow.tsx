import { createElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { useWindowState, type WinState } from '../../lib/desktop';
import { t } from '../../i18n';
import { FloatingWindow, WIN_MARGIN } from './FloatingWindow';

export const CHAT_WINDOW = 'rozmowa';
export const PENDING_WINDOW = 'oczekujace';
const CLOSED: WinState = { x: -1, y: -1, open: false };

/**
 * Okno z ekranem aplikacji (opcja C, 14.12.2026): rozmowa i Oczekujące obok karty w Odkrywaj. W środku ten sam ekran co na telefonie
 * (ramka z adresem `?okno=1` – aplikacja w ramce chowa pasek zakładek i nie otwiera własnych okien), więc działa wszystko: pisanie,
 * reakcje, zdjęcia, decyzje. Sesja wspólna z kartą (ta sama strona, ten sam `localStorage`).
 */
function AppWindow({ id, title, label, width, place }: { id: string; title: string; label: string; width: number; place: (s: { width: number; height: number }) => { x: number; y: number } }) {
  const [win] = useWindowState(id, CLOSED);
  if (!win.open || !win.ref) return null;
  const src = `${win.ref}${win.ref.includes('?') ? '&' : '?'}okno=1`;
  return (
    <FloatingWindow id={id} initial={CLOSED} title={title} label={label} width={width} maxHeight={760} place={place}>
      <View style={styles.frame}>
        {createElement('iframe', { key: src, src, title: label, style: { border: 0, width: '100%', height: '100%', background: 'transparent' } })}
      </View>
    </FloatingWindow>
  );
}

export function ChatWindow() {
  const [win] = useWindowState(CHAT_WINDOW, CLOSED);
  const name = win.name ?? t('Rozmowa');
  return <AppWindow id={CHAT_WINDOW} title={t('Rozmowa · {name}', { name })} label={t('Rozmowa · {name}', { name })} width={420} place={() => ({ x: WIN_MARGIN, y: WIN_MARGIN })} />;
}

export function PendingWindow() {
  return <AppWindow id={PENDING_WINDOW} title={t('Oczekujące')} label={t('Oczekujące')} width={420} place={() => ({ x: WIN_MARGIN + 36, y: WIN_MARGIN + 36 })} />;
}

const styles = StyleSheet.create({
  frame: { flex: 1, overflow: 'hidden' },
});
