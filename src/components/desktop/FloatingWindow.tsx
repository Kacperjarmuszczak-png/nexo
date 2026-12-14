import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { colors, font } from '../../theme/tokens';
import { useWindowState, type WinState } from '../../lib/desktop';
import { GlassCard } from '../GlassCard';
import { Icon } from '../Icon';
import { T } from '../Text';
import { t } from '../../i18n';

/** Margines od krawędzi okna przeglądarki, do którego okna się przyciągają (jak w macOS). */
export const WIN_MARGIN = 24;
const SNAP = 20;
const HEAD_H = 44;
/** Dół zostaje na dock. */
export const DOCK_SPACE = 96;

/** Kolejność okien – kliknięte idzie na wierzch (tylko w tej karcie przeglądarki). */
let topZ = 50;

/**
 * Pływające okno na laptopie (opcja C, 14.12.2026): szklane, przeciągane za górny pasek, przy krawędziach przyciąga się
 * do `WIN_MARGIN`, „–” chowa (do docka), kliknięcie wyciąga na wierzch. Położenie i otwarcie pamięta przeglądarka (`nexo-okna`).
 * `place` – domyślne miejsce, dopóki ktoś okna nie przesunie.
 */
export function FloatingWindow({ id, initial, title, width: W, maxHeight, place, children, label }: {
  id: string; initial: WinState; title: string; width: number; maxHeight: number;
  place: (screen: { width: number; height: number }) => { x: number; y: number };
  children: ReactNode; label: string;
}) {
  const { width, height } = useWindowDimensions();
  const [win, setWin] = useWindowState(id, initial);
  const [dragging, setDragging] = useState(false);
  const [z, setZ] = useState(() => ++topZ);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  if (!win.open) return null;

  const clamp = (x: number, y: number) => ({
    x: Math.min(Math.max(x, WIN_MARGIN - W + 80), width - 80),
    y: Math.min(Math.max(y, 0), height - DOCK_SPACE - HEAD_H),
  });
  const pos = win.x < 0 || win.y < 0 ? place({ width, height }) : clamp(win.x, win.y);
  const h = Math.min(maxHeight, height - WIN_MARGIN - DOCK_SPACE);
  // Okno przesunięte niżej skraca się, żeby nie wchodzić na dock.
  const winH = Math.max(HEAD_H, Math.min(h, height - DOCK_SPACE - pos.y));
  const front = () => { if (z !== topZ) setZ(++topZ); };

  const onDown = (e: { nativeEvent: PointerEvent; currentTarget: unknown }) => {
    const ev = e.nativeEvent;
    // „–” na pasku nie zaczyna przeciągania (przechwycenie wskaźnika zabierało mu kliknięcie).
    if ((ev.target as Element | null)?.closest?.('[role="button"]')) return;
    drag.current = { dx: ev.clientX - pos.x, dy: ev.clientY - pos.y };
    setDragging(true);
    (e.currentTarget as Element).setPointerCapture?.(ev.pointerId);
  };
  const onMove = (e: { nativeEvent: PointerEvent }) => {
    const d = drag.current;
    if (!d) return;
    let { x, y } = clamp(e.nativeEvent.clientX - d.dx, e.nativeEvent.clientY - d.dy);
    if (Math.abs(x - WIN_MARGIN) < SNAP) x = WIN_MARGIN;
    if (Math.abs(x + W - (width - WIN_MARGIN)) < SNAP) x = width - WIN_MARGIN - W;
    if (Math.abs(y - WIN_MARGIN) < SNAP) y = WIN_MARGIN;
    setWin({ x, y }, false);
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    setWin({}, true);
  };
  // Zdarzenia wskaźnika (tylko web – okna są tylko na laptopie).
  const dragProps = { onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp } as object;

  return (
    <View style={[styles.win, { left: pos.x, top: pos.y, width: W, height: winH, zIndex: z }, dragging && styles.lifted]}
      aria-label={label} {...({ onPointerDownCapture: front } as object)}>
      <GlassCard padded={false} style={[StyleSheet.absoluteFill, styles.glass]} />
      <View style={[styles.head, { cursor: dragging ? 'grabbing' : 'grab' } as object]} {...dragProps}>
        <View style={styles.grip} aria-hidden>
          {[0, 1, 2].map((i) => <View key={i} style={styles.gripDot} />)}
        </View>
        <T style={styles.title} numberOfLines={1}>{title}</T>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Schowaj do docka')} onPress={() => setWin({ open: false })} style={styles.min}>
          <Icon name="minus" size={14} color={colors.text} strokeWidth={2.6} />
        </Pressable>
      </View>
      {/* Przy przeciąganiu treść (np. ramka z rozmową) nie łapie wskaźnika – okno nie „gubi” myszy. */}
      <View style={[{ flex: 1 }, dragging && ({ pointerEvents: 'none' } as object)]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  win: { position: 'absolute', borderRadius: 28, overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.4)' } as object,
  lifted: { boxShadow: '0 30px 80px rgba(0,0,0,0.55)' } as object,
  glass: { borderRadius: 28 },
  head: { height: HEAD_H, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 18, paddingRight: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)', userSelect: 'none', touchAction: 'none' } as object,
  grip: { flexDirection: 'row', gap: 4 },
  gripDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.5)' },
  title: { flex: 1, fontFamily: font.bold, fontSize: 14, color: colors.text },
  min: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
});
