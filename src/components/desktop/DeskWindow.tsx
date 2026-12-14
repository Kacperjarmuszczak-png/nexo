import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { colors, font } from '../../theme/tokens';
import { useWindowState, type WinState } from '../../lib/desktop';
import { GlassCard } from '../GlassCard';
import { Icon } from '../Icon';
import { T } from '../Text';
import { t } from '../../i18n';

/** Margines, do którego okna przyciągają się przy krawędziach (jak w projekcie C). */
export const EDGE = 24;
const SNAP = 20;
const HEAD_H = 44;

let topZ = 20;

/**
 * Okno z projektu C (15.12.2026): szkło z ciemnym wypełnieniem, zaokrąglenie 28, pasek 44 px z trzema kropkami, nazwą i „–”
 * („Schowaj do docka”). Przeciągane za pasek; przy lewej / prawej / górnej krawędzi przyciąga się do `EDGE`. Kliknięte – na wierzch.
 * `place` – miejsce domyślne, dopóki ktoś okna nie przesunie (położenie pamięta przeglądarka).
 */
export function DeskWindow({ id, initial, title, w, h, place, children }: {
  id: string; initial: WinState; title: string; w: number; h: number;
  place: (screen: { width: number; height: number }) => { x: number; y: number }; children: ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const [win, setWin] = useWindowState(id, initial);
  const [dragging, setDragging] = useState(false);
  const [z, setZ] = useState(() => ++topZ);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  if (!win.open) return null;

  const clamp = (x: number, y: number) => ({ x: Math.max(-w + 80, Math.min(width - 80, x)), y: Math.max(0, Math.min(height - 60, y)) });
  const pos = win.x < 0 || win.y < 0 ? place({ width, height }) : clamp(win.x, win.y);
  const front = () => { if (z !== topZ) setZ(++topZ); };

  const onDown = (e: { nativeEvent: PointerEvent; currentTarget: unknown }) => {
    const ev = e.nativeEvent;
    if ((ev.target as Element | null)?.closest?.('[role="button"]')) return;
    drag.current = { dx: ev.clientX - pos.x, dy: ev.clientY - pos.y };
    setDragging(true);
    (e.currentTarget as Element).setPointerCapture?.(ev.pointerId);
  };
  const onMove = (e: { nativeEvent: PointerEvent }) => {
    const d = drag.current;
    if (!d) return;
    let { x, y } = clamp(e.nativeEvent.clientX - d.dx, e.nativeEvent.clientY - d.dy);
    if (Math.abs(x - EDGE) < SNAP) x = EDGE;
    if (Math.abs(x + w - (width - EDGE)) < SNAP) x = width - EDGE - w;
    if (Math.abs(y - EDGE) < SNAP) y = EDGE;
    setWin({ x, y }, false);
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    setWin({}, true);
  };
  const dragProps = { onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp } as object;

  return (
    <View aria-label={title} style={[styles.win, { left: pos.x, top: pos.y, width: w, height: Math.min(h, height - pos.y - 8), zIndex: z }, dragging && styles.lifted]}
      {...({ onPointerDownCapture: front } as object)}>
      <GlassCard padded={false} style={[StyleSheet.absoluteFill, styles.radius]} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.fill]} />
      <View style={[styles.head, { cursor: dragging ? 'grabbing' : 'grab' } as object]} {...dragProps}>
        <View style={styles.grip} aria-hidden>{[0, 1, 2].map((i) => <View key={i} style={styles.gripDot} />)}</View>
        <T style={styles.title} numberOfLines={1}>{title}</T>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Schowaj do docka')} onPress={() => setWin({ open: false })} style={styles.min}>
          <Icon name="minus" size={12} color={colors.text} strokeWidth={3} />
        </Pressable>
      </View>
      <View style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  win: { position: 'absolute', borderRadius: 28, overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.4)' } as object,
  lifted: { boxShadow: '0 30px 80px rgba(0,0,0,0.55)' } as object,
  radius: { borderRadius: 28 },
  fill: { backgroundColor: 'rgba(36,12,24,0.62)', borderRadius: 28 },
  head: { height: HEAD_H, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 18, paddingRight: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)', userSelect: 'none', touchAction: 'none' } as object,
  grip: { flexDirection: 'row', gap: 4 },
  gripDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.5)' },
  title: { flex: 1, fontFamily: font.bold, fontSize: 14, color: colors.text },
  min: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
});
