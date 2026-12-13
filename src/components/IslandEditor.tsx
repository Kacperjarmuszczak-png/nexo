import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BUBBLE_KEYS, ISLAND_MAX, ISLAND_PILLS, ISLAND_TILES, type BubbleKey, type BubbleShape, type IslandPill, type IslandTile } from '../../shared/island';
import { t } from '../i18n';
import { BUBBLE_LABELS, PILL_LABELS, TILE_DEFS, saveIsland, useIsland } from '../lib/island';
import { reducedMotion } from '../lib/motion';
import { useSession } from '../lib/session';
import { colors, font, radius, space } from '../theme/tokens';
import { IconCircle } from './bits';
import { GlassCard, NO_SHADOW } from './GlassCard';
import { LinearGradient } from './Gradient';
import { Icon } from './Icon';
import { BodyPortal } from './portal';
import { T } from './Text';
import { Wordmark } from './Wordmark';

/**
 * Edytor własnej wyspy (13.12.2026, wariant 6 z artefaktu „Nexo – własna wyspa (1–5)”): u góry wyspa w trybie edycji
 * (kafelki lekko się trzęsą, „−” chowa, świecące „Upuść tutaj”), na dole szuflada z wyborem zamkniętej pigułki i pozostałymi
 * funkcjami („+” albo przytrzymaj i przeciągnij do wyspy; kafelek z wyspy przeciągnięty w dół wraca do szuflady).
 * „Gotowe” zapisuje (`saveIsland`), tło / ✕ zamyka bez zmian.
 */
const GAP = space.sm;
const TILE_H = 84;
/** Po przeciągnięciu dotknięcie (Pressable) nie liczy się jeszcze przez chwilę. */
const DRAG_GRACE = 400;

type Where = 'island' | 'drawer';
interface Rect { x: number; y: number; w: number; h: number }
const inside = (r: Rect | null, x: number, y: number) => !!r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export function IslandEditor({ onClose }: { onClose: () => void }) {
  const { me } = useSession();
  const saved = useIsland();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const [tiles, setTiles] = useState<IslandTile[]>(saved.tiles);
  const [pill, setPill] = useState<IslandPill>(saved.pill);
  // Bańki obok pigułki (opcja 6): kształt × liczba i funkcje w kolejności dotknięć.
  const [shape, setShape] = useState<BubbleShape>(saved.bubbles.shape);
  const [items, setItems] = useState<BubbleKey[]>(saved.bubbles.items);
  const pickShape = (sh: BubbleShape, n: 1 | 2) => {
    setShape(sh);
    setItems((list) => (n === 1 ? list.slice(0, 1) : list.length >= 2 ? list : [...list, BUBBLE_KEYS.find((k) => !list.includes(k))!]));
  };
  // Jedna bańka – dotknięcie zamienia funkcję; dwie – nowa wypiera starszą (kolejność jak w dotknięciach).
  const pickItem = (k: BubbleKey) => setItems((list) => (list.includes(k) ? list : list.length < 2 ? [k] : [list[1], k]));
  const [dragging, setDragging] = useState<{ key: IslandTile; from: Where } | null>(null);
  const draggedAt = useRef(0);
  const islandRef = useRef<React.ComponentRef<typeof View>>(null);
  const drawerRef = useRef<React.ComponentRef<typeof View>>(null);
  const islandRect = useRef<Rect | null>(null);
  const drawerRect = useRef<Rect | null>(null);
  const gx = useSharedValue(0);
  const gy = useSharedValue(0);

  const cardW = Math.min(W - space.lg * 2, 480);
  const tileW = Math.floor((cardW - space.md * 2 - 2 - GAP * 3) / 4);
  const free = ISLAND_TILES.filter((k) => !tiles.includes(k));
  const room = tiles.length < ISLAND_MAX;

  const measure = (ref: React.RefObject<React.ComponentRef<typeof View> | null>, into: React.RefObject<Rect | null>) => {
    ref.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
      into.current = { x, y, w, h };
    });
  };

  const add = (k: IslandTile) => setTiles((list) => (list.includes(k) || list.length >= ISLAND_MAX ? list : [...list, k]));
  const remove = (k: IslandTile) => setTiles((list) => list.filter((x) => x !== k));
  const tap = (k: IslandTile, where: Where) => {
    if (Date.now() - draggedAt.current < DRAG_GRACE) return;
    if (where === 'island') remove(k);
    else add(k);
  };
  const start = (key: IslandTile, from: Where) => {
    measure(islandRef, islandRect);
    measure(drawerRef, drawerRect);
    setDragging({ key, from });
  };
  const drop = (key: IslandTile, from: Where, x: number, y: number, canceled: boolean) => {
    draggedAt.current = Date.now();
    setDragging(null);
    if (canceled) return;
    if (from === 'drawer' && inside(islandRect.current, x, y)) add(key);
    if (from === 'island' && (inside(drawerRect.current, x, y) || !inside(islandRect.current, x, y))) remove(key);
  };
  const done = () => {
    void saveIsland({ tiles, pill, bubbles: { shape, items } }, me?.id ?? null);
    onClose();
  };

  const ghost = useAnimatedStyle(() => ({ transform: [{ translateX: gx.value - tileW / 2 }, { translateY: gy.value - TILE_H / 2 }, { rotate: '6deg' }, { scale: 1.1 }] }));
  const dragged = dragging ? TILE_DEFS[dragging.key] : null;

  const body = (
    <View style={styles.fill}>
      <Pressable accessibilityLabel={t('Zamknij bez zmian')} onPress={onClose} style={[StyleSheet.absoluteFill, styles.scrim]} />
      <View pointerEvents="box-none" style={[styles.fill, { paddingTop: insets.top + space.md, alignItems: 'center' }]}>
        <View ref={islandRef} collapsable={false} onLayout={() => measure(islandRef, islandRect)} style={{ width: cardW }}>
          <GlassCard padded={false} style={styles.island}>
            <View style={styles.head}>
              <Wordmark size={22} beta />
              <T style={styles.headTitle} numberOfLines={1}>{t('Układasz wyspę')}</T>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Gotowe')} onPress={done} style={({ pressed }) => [styles.doneWrap, pressed ? { opacity: 0.8 } : null]}>
                <LinearGradient colors={[colors.accent2, colors.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.done}>
                  <T style={styles.doneText}>{t('Gotowe')}</T>
                </LinearGradient>
              </Pressable>
            </View>
            <View style={styles.grid}>
              {tiles.map((k, i) => (
                <DragTile key={k} k={k} where="island" width={tileW} index={i} jiggle onTap={tap} onStart={start} onDrop={drop} gx={gx} gy={gy} hidden={dragging?.key === k} />
              ))}
              {room ? (
                <View style={[styles.slot, { width: tileW }, dragging?.from === 'drawer' ? styles.slotHot : null]}>
                  <T style={styles.slotText}>{t('Upuść tutaj')}</T>
                </View>
              ) : null}
            </View>
            <T style={styles.hint}>
              {room
                ? t('{n} z {max} · dotknij „−” albo przeciągnij kafelek w dół, żeby go schować', { n: tiles.length, max: ISLAND_MAX })
                : t('Wyspa pełna – {max} z {max}', { max: ISLAND_MAX })}
            </T>
          </GlassCard>
        </View>
        <View style={{ flex: 1 }} pointerEvents="none" />
        <View ref={drawerRef} collapsable={false} onLayout={() => measure(drawerRef, drawerRect)} style={{ width: '100%', maxWidth: 520 }}>
          <GlassCard padded={false} style={[styles.drawer, { maxHeight: H * 0.6, paddingBottom: Math.max(insets.bottom, space.lg) }]}>
            <View style={styles.handle} />
            <T variant="label" style={styles.label}>{t('Zamknięta wyspa pokazuje')}</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {ISLAND_PILLS.map((m) => (
                <Pressable key={m} accessibilityRole="radio" accessibilityState={{ selected: pill === m }} onPress={() => setPill(m)}
                  style={[styles.chip, pill === m ? styles.chipOn : null]}>
                  <T style={styles.chipText}>{t(PILL_LABELS[m])}</T>
                </Pressable>
              ))}
            </ScrollView>
            <T variant="label" style={[styles.label, { marginTop: space.xs }]}>{t('Obok wyspy')}</T>
            <View style={styles.shapes}>
              {SHAPES.map((o) => {
                const on = o.shape === shape && o.n === items.length;
                return (
                  <Pressable key={o.title} accessibilityRole="radio" accessibilityLabel={t(o.title)} accessibilityState={{ selected: on }} onPress={() => pickShape(o.shape, o.n)}
                    style={[styles.shape, on ? styles.chipOn : null]}>
                    <View style={styles.shapeArt}>
                      <View style={styles.shapePill} />
                      {o.shape === 'capsule' ? (
                        <View style={[styles.shapeBubble, { width: 26 }]}>{o.n === 2 ? <View style={styles.shapeSplit} /> : null}</View>
                      ) : Array.from({ length: o.n }, (_, i) => <View key={i} style={[styles.shapeBubble, { width: 12 }]} />)}
                    </View>
                    <T style={styles.shapeText} numberOfLines={2}>{t(o.title)}</T>
                  </Pressable>
                );
              })}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {BUBBLE_KEYS.map((k) => {
                const at = items.indexOf(k);
                return (
                  <Pressable key={k} accessibilityRole={items.length > 1 ? 'checkbox' : 'radio'} accessibilityLabel={t('Obok wyspy: {name}', { name: t(BUBBLE_LABELS[k]) })} accessibilityState={{ selected: at >= 0 }} onPress={() => pickItem(k)}
                    style={[styles.chip, styles.chipRow, at >= 0 ? styles.chipOn : null]}>
                    {at >= 0 && items.length > 1 ? <View style={styles.order}><T style={styles.orderText}>{at + 1}</T></View> : null}
                    <T style={styles.chipText}>{t(BUBBLE_LABELS[k])}</T>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.drawerHead}>
              <T style={styles.drawerTitle}>{t('Szuflada')}</T>
              <T style={styles.drawerHint}>{t('przytrzymaj i przeciągnij')}</T>
            </View>
            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={[styles.grid, styles.drawerGrid]} showsVerticalScrollIndicator={false}>
              {free.length ? free.map((k) => (
                <DragTile key={k} k={k} where="drawer" width={tileW} onTap={tap} onStart={start} onDrop={drop} gx={gx} gy={gy} hidden={dragging?.key === k} disabled={!room} />
              )) : <T style={styles.hint}>{t('Wszystko jest już w wyspie.')}</T>}
            </ScrollView>
          </GlassCard>
        </View>
      </View>
      {dragged ? (
        <Animated.View pointerEvents="none" style={[styles.ghost, { width: tileW }, ghost]}>
          <TileFace icon={dragged.icon} title={t(dragged.title)} />
        </Animated.View>
      ) : null}
    </View>
  );

  if (Platform.OS === 'web') return <BodyPortal><View style={styles.fixed}>{body}</View></BodyPortal>;
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>{body}</Modal>;
}

function TileFace({ icon, title }: { icon: (typeof TILE_DEFS)[IslandTile]['icon']; title: string }) {
  return (
    <GlassCard padded={false} style={[styles.tile, NO_SHADOW]}>
      <IconCircle name={icon} size={38} />
      <T style={styles.tileLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{title}</T>
    </GlassCard>
  );
}

function DragTile({ k, where, width, index = 0, jiggle = false, hidden, disabled, onTap, onStart, onDrop, gx, gy }: {
  k: IslandTile; where: Where; width: number; index?: number; jiggle?: boolean; hidden?: boolean; disabled?: boolean;
  onTap: (k: IslandTile, where: Where) => void;
  onStart: (k: IslandTile, where: Where) => void;
  onDrop: (k: IslandTile, where: Where, x: number, y: number, canceled: boolean) => void;
  gx: SharedValue<number>; gy: SharedValue<number>;
}) {
  const def = TILE_DEFS[k];
  // Trzęsienie jak w trybie edycji iPhone'a – sąsiednie kafelki w przeciwnej fazie.
  const rot = useSharedValue(0);
  useEffect(() => {
    if (!jiggle || reducedMotion()) return;
    const a = index % 2 ? 1.4 : -1.4;
    rot.value = withRepeat(withSequence(withTiming(a, { duration: 160 }), withTiming(-a, { duration: 160 })), -1, true);
  }, [jiggle, index, rot]);
  const shake = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));
  const pan = usePanGesture({
    enabled: !disabled,
    activateAfterLongPress: 220,
    onActivate: (e) => {
      'worklet';
      gx.value = e.absoluteX;
      gy.value = e.absoluteY;
      scheduleOnRN(onStart, k, where);
    },
    onUpdate: (e) => {
      'worklet';
      gx.value = e.absoluteX;
      gy.value = e.absoluteY;
    },
    onDeactivate: (e) => {
      'worklet';
      scheduleOnRN(onDrop, k, where, e.absoluteX, e.absoluteY, !!e.canceled);
    },
  });
  const label = where === 'island' ? t('Schowaj z wyspy: {name}', { name: t(def.title) }) : t('Dodaj do wyspy: {name}', { name: t(def.title) });
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ width }, shake, hidden ? { opacity: 0.25 } : null, disabled ? { opacity: 0.5 } : null]}>
        <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={() => onTap(k, where)}>
          <TileFace icon={def.icon} title={t(def.title)} />
          <View style={[styles.badge, where === 'drawer' ? styles.badgeAdd : null]}>
            <Icon name={where === 'island' ? 'minus' : 'plus'} size={13} color={colors.text} strokeWidth={2.6} />
          </View>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

const SHAPES: { shape: BubbleShape; n: 1 | 2; title: string }[] = [
  { shape: 'ball', n: 1, title: '1 kula' },
  { shape: 'capsule', n: 1, title: '1 prostokąt' },
  { shape: 'ball', n: 2, title: '2 kule' },
  { shape: 'capsule', n: 2, title: '2 w prostokącie' },
];

const styles = StyleSheet.create({
  shapes: { flexDirection: 'row', gap: space.sm, paddingTop: space.sm },
  shape: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: space.sm, paddingHorizontal: 4, borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', backgroundColor: 'rgba(255,255,255,0.08)' },
  shapeArt: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 12 },
  shapePill: { width: 26, height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.55)' },
  shapeBubble: { height: 12, borderRadius: 6, backgroundColor: colors.accent, alignItems: 'center' },
  shapeSplit: { width: 2, height: 12, backgroundColor: 'rgba(40,10,25,0.7)' },
  shapeText: { fontFamily: font.semibold, fontSize: 12, lineHeight: 15, color: colors.text, textAlign: 'center' },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  order: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  orderText: { fontFamily: font.bold, fontSize: 11, color: colors.textOnAccent },
  fixed: { position: 'fixed' as 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000 },
  fill: { flex: 1 },
  scrim: { backgroundColor: 'rgba(10,4,8,0.5)' },
  island: { borderRadius: 34, padding: space.md, paddingTop: space.xs, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 52 },
  headTitle: { flex: 1, textAlign: 'center', fontFamily: font.semibold, fontSize: 17, color: colors.text },
  doneWrap: { borderRadius: 18, overflow: 'hidden' },
  done: { height: 36, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontFamily: font.bold, fontSize: 15, color: colors.textOnAccent },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: { height: TILE_H, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 2 },
  tileLabel: { fontFamily: font.semibold, fontSize: 12, lineHeight: 15, color: colors.text, textAlign: 'center' },
  badge: { position: 'absolute', top: -6, left: -6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(60,40,50,0.95)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
  badgeAdd: { backgroundColor: '#FF5FA2' },
  slot: { height: TILE_H, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.accent, backgroundColor: 'rgba(255,125,176,0.12)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  slotHot: { backgroundColor: 'rgba(255,125,176,0.3)', borderColor: '#FFC2DA' },
  slotText: { fontFamily: font.semibold, fontSize: 12, lineHeight: 15, color: '#FFC2DA', textAlign: 'center' },
  hint: { fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
  drawer: { borderTopLeftRadius: 32, borderTopRightRadius: 32, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingHorizontal: space.lg, paddingTop: space.md },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)', marginBottom: space.md },
  label: { color: colors.textMuted },
  chips: { gap: space.sm, paddingVertical: space.sm },
  chip: { height: 36, paddingHorizontal: space.md, borderRadius: 18, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', backgroundColor: 'rgba(255,255,255,0.08)' },
  chipOn: { borderColor: colors.accent, backgroundColor: 'rgba(255,125,176,0.28)' },
  chipText: { fontFamily: font.semibold, fontSize: 13, color: colors.text },
  drawerHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: space.sm },
  drawerTitle: { fontFamily: font.bold, fontSize: 22, lineHeight: 28, color: colors.text },
  drawerHint: { fontSize: 13, color: colors.textMuted },
  drawerGrid: { paddingTop: space.md, paddingLeft: 6, paddingBottom: space.xs },
  ghost: { position: 'absolute', left: 0, top: 0, zIndex: 10, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 14 } },
});
