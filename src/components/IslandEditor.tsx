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
import { MICRO, colors, font, radius, space, type } from '../theme/tokens';
import { IconCircle } from './bits';
import { GlassCard, GLASS_BLUR, LIGHT_TINT, NO_SHADOW } from './GlassCard';
import { BUBBLE, BUBBLE_GAP, BubbleGroup, bubblesTight, bubblesWidth, type BubbleData } from './IslandBubbles';
import { LinearGradient } from './Gradient';
import { Icon } from './Icon';
import { BodyPortal } from './portal';
import { T } from './Text';
import { Wordmark } from './Wordmark';

/**
 * Edytor własnej wyspy. Od 13.12.2026 (prośba właściciela „Opcja 4 i 5 … połącz je razem”, artefakt „Nexo – edytor wyspy, 5 stylów
 * (czytelniej)”): u góry prawdziwa zamknięta wyspa dokładnie w swoim miejscu – pigułka i bańki z numerami 1 / 2 (wybrane świeci na różowo);
 * dotknięcie pigułki, bańki albo „Otwarta wyspa – kafelki” przełącza zakładkę na dole (styl 4). Na dole zakładki Pigułka / Obok wyspy / Kafelki
 * (styl 5): „Obok wyspy” – kształt (Kule / Prostokąt, 1 / 2) i wiersze „Miejsce 1 / Miejsce 2” z tym samym numerem co bańka, rozwijane na miejscu;
 * „Kafelki” – dawny tryb edycji (trzęsące się kafelki, „−”, „+”, przytrzymaj i przeciągnij). „Gotowe” zapisuje (`saveIsland`), tło / ✕ zamyka bez zmian.
 */
const GAP = space.sm;
const TILE_H = 84;
/** Po przeciągnięciu dotknięcie (Pressable) nie liczy się jeszcze przez chwilę. */
const DRAG_GRACE = 400;
/** Wysokość zamkniętej pigułki – jak w `HeaderPill` / `headerSpace`. */
const PILL_H = BUBBLE;

type Where = 'island' | 'drawer';
type Tab = 'pill' | 'bub' | 'tiles';
interface Rect { x: number; y: number; w: number; h: number }
const inside = (r: Rect | null, x: number, y: number) => !!r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

const TABS: { key: Tab; title: string }[] = [
  { key: 'pill', title: 'Pigułka' },
  { key: 'bub', title: 'Obok wyspy' },
  { key: 'tiles', title: 'Kafelki' },
];

/** Co dokładnie pokazuje każdy tryb pigułki – podpis w zakładce „Pigułka”. */
const PILL_HINTS: Record<IslandPill, string> = {
  live: 'Kto pisze, randka, nowe osoby – co się dzieje',
  screen: 'Nazwa ekranu, na którym jesteś',
  pending: 'Ile osób czeka w Oczekujących',
  chat: 'Imię z ostatniej rozmowy i nowe wiadomości',
  date: 'Dzień i godzina umówionej randki',
  type: 'Ile procent Twojego typu Nexo już zna',
};

/** Prostokąty miejsc (bańek) w rzędzie obok pigułki – do obwódki i numerka nad każdą. */
function slotRects(shape: BubbleShape, n: number): { x: number; w: number }[] {
  if (shape === 'ball') return Array.from({ length: n }, (_, i) => ({ x: i * (BUBBLE + BUBBLE_GAP), w: BUBBLE }));
  const w = bubblesWidth({ shape, items: Array(n).fill('typ') });
  return n === 1 ? [{ x: 0, w }] : [{ x: 0, w: w / 2 }, { x: w / 2, w: w / 2 }];
}

export function IslandEditor({ onClose, data, pillText }: {
  onClose: () => void;
  /** Dane do baniek (to samo, co pokazuje wyspa). */
  data: BubbleData;
  /** Napis zamkniętej pigułki w danym trybie (null – w tej chwili nie ma czego pokazać). */
  pillText: (m: IslandPill) => string | null;
}) {
  const { me } = useSession();
  const saved = useIsland();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const [tiles, setTiles] = useState<IslandTile[]>(saved.tiles);
  const [pill, setPill] = useState<IslandPill>(saved.pill);
  const [shape, setShape] = useState<BubbleShape>(saved.bubbles.shape);
  const [items, setItems] = useState<BubbleKey[]>(saved.bubbles.items);
  const [tab, setTab] = useState<Tab>('bub');
  /** Które miejsce (bańka) jest wybrane – świeci u góry i jest rozwinięte w zakładce. */
  const [sel, setSel] = useState<number | null>(0);
  const n = items.length;

  const pickShape = (sh: BubbleShape, count: 1 | 2) => {
    setShape(sh);
    setItems((list) => (count === 1 ? list.slice(0, 1) : list.length >= 2 ? list : [...list, BUBBLE_KEYS.find((k) => !list.includes(k))!]));
    if (count === 1) setSel((s) => (s === null ? null : 0));
  };
  /** Funkcja na miejscu `i`; jeśli stoi już na drugim – zamieniają się miejscami. Po wyborze zaznaczenie przechodzi na następne miejsce. */
  const setItem = (i: number, k: BubbleKey) => {
    setItems((list) => {
      const next = list.slice();
      const j = next.indexOf(k);
      if (j >= 0 && j !== i) next[j] = next[i];
      next[i] = k;
      return next;
    });
    setSel(n > 1 && i === 0 ? 1 : null);
  };
  const focusSlot = (i: number) => {
    setTab('bub');
    setSel(i);
  };

  const [dragging, setDragging] = useState<{ key: IslandTile; from: Where } | null>(null);
  const draggedAt = useRef(0);
  const islandRef = useRef<React.ComponentRef<typeof View>>(null);
  const drawerRef = useRef<React.ComponentRef<typeof View>>(null);
  const islandRect = useRef<Rect | null>(null);
  const drawerRect = useRef<Rect | null>(null);
  const gx = useSharedValue(0);
  const gy = useSharedValue(0);

  const rowW = Math.min(W - space.lg * 2, 440);
  const bW = bubblesWidth({ shape, items });
  const pillW = rowW - bW - BUBBLE_GAP;
  const sheetW = Math.min(W, 520);
  const tileW = Math.floor((sheetW - space.lg * 2 - 2 - GAP * 3) / 4);
  const free = ISLAND_TILES.filter((k) => !tiles.includes(k));
  const room = tiles.length < ISLAND_MAX;
  const slots = slotRects(shape, n);
  const shown = pillText(pill);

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
  const pillOn = tab === 'pill';

  const preview = (
    <View style={{ width: rowW }}>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Zmień, co pokazuje pigułka')} onPress={() => setTab('pill')}
          style={[styles.pillWrap, { width: pillW }, pillOn ? styles.on : null]}>
          <GlassCard padded={false} blur={GLASS_BLUR} tint={LIGHT_TINT} style={styles.pill}>
            <Wordmark size={bubblesTight({ shape, items }) ? 18 : 20} beta />
            <T style={[styles.pillText, shown ? null : { color: colors.textMuted }]} numberOfLines={1}>{shown ?? t(PILL_LABELS[pill])}</T>
          </GlassCard>
        </Pressable>
        <View style={{ width: bW, height: PILL_H }}>
          <View pointerEvents="none"><BubbleGroup b={{ shape, items }} d={data} /></View>
          {slots.map((r, i) => {
            const on = tab === 'bub' && sel === i;
            return (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={t('Miejsce {n}: {name}. Zmień', { n: i + 1, name: t(BUBBLE_LABELS[items[i]]) })}
                onPress={() => focusSlot(i)} style={[styles.slotHit, { left: r.x, width: r.w }, on ? styles.on : null]}>
                {n > 1 ? <View style={[styles.num, on ? styles.numOn : null]}><T style={styles.numText}>{i + 1}</T></View> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={styles.pointers}>
        <T style={[styles.pointer, { width: pillW }]}>{t('↑ pigułka')}</T>
        <T style={[styles.pointer, { flex: 1, textAlign: 'right' }]} numberOfLines={1}>{t('↑ obok wyspy')}</T>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Otwarta wyspa – kafelki')} onPress={() => setTab('tiles')}
        style={[styles.openWrap, tab === 'tiles' ? styles.on : null]}>
        <GlassCard padded={false} blur={GLASS_BLUR} tint={LIGHT_TINT} style={styles.openBar}>
          <Icon name="chevron-down" size={16} color={colors.text} />
          <T style={styles.openText}>{t('Otwarta wyspa – kafelki ({n})', { n: tiles.length })}</T>
        </GlassCard>
      </Pressable>
    </View>
  );

  const pillTab = (
    <View style={{ gap: space.sm }}>
      {ISLAND_PILLS.map((m) => {
        const on = pill === m;
        return (
          <Pressable key={m} accessibilityRole="radio" accessibilityLabel={t(PILL_LABELS[m])} accessibilityState={{ selected: on }} onPress={() => setPill(m)}
            style={[styles.listRow, on ? styles.chipOn : null]}>
            <View style={[styles.radio, on ? styles.radioOn : null]}>{on ? <View style={styles.radioDot} /> : null}</View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T style={styles.rowTitle}>{t(PILL_LABELS[m])}</T>
              <T style={styles.rowSub} numberOfLines={1}>{t(PILL_HINTS[m])}</T>
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  const bubTab = (
    <View style={{ gap: space.md }}>
      <View style={styles.segRow}>
        <Segmented style={{ flex: 1 }} value={shape} onChange={(v) => pickShape(v, n as 1 | 2)}
          options={[{ value: 'ball', label: 'Kule' }, { value: 'capsule', label: 'Prostokąt' }]} />
        <Segmented value={n as 1 | 2} onChange={(v) => pickShape(shape, v)} width={52}
          options={[{ value: 1 as const, label: '1', a11y: 'Jedna bańka' }, { value: 2 as const, label: '2', a11y: 'Dwie bańki' }]} />
      </View>
      {items.map((k, i) => {
        const open = sel === i;
        return (
          <View key={i} style={{ gap: space.sm }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={t('Miejsce {n}: {name}', { n: i + 1, name: t(BUBBLE_LABELS[k]) })}
              onPress={() => setSel(open ? null : i)} style={[styles.listRow, open ? styles.chipOn : null]}>
              <View style={[styles.num, styles.numStatic, open ? styles.numOn : null]}><T style={styles.numText}>{i + 1}</T></View>
              <T style={[styles.rowTitle, { flex: 1 }]}>{n > 1 ? t('Miejsce {n}', { n: i + 1 }) : t('Bańka')}</T>
              <T style={styles.rowValue} numberOfLines={1}>{t(BUBBLE_LABELS[k])}</T>
              <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
            </Pressable>
            {open ? (
              <View style={styles.chipWrap}>
                {BUBBLE_KEYS.map((f) => {
                  const at = items.indexOf(f);
                  return (
                    <Pressable key={f} accessibilityRole="radio" accessibilityLabel={t('Miejsce {n}: {name}', { n: i + 1, name: t(BUBBLE_LABELS[f]) })} accessibilityState={{ selected: at === i }}
                      onPress={() => setItem(i, f)} style={[styles.chip, styles.chipRow, at === i ? styles.chipOn : null]}>
                      {at >= 0 && at !== i ? <View style={styles.order}><T style={styles.orderText}>{at + 1}</T></View> : null}
                      <T style={styles.chipText}>{t(BUBBLE_LABELS[f])}</T>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}
      <T style={styles.hint}>{n > 1 ? t('Numer na bańce u góry = numer miejsca. Funkcja z drugiego miejsca zamienia się z tą.') : t('Dotknij bańki u góry albo wiersza, żeby zmienić, co pokazuje.')}</T>
    </View>
  );

  const tilesTab = (
    <View style={{ gap: space.sm }}>
      <T variant="label" style={styles.label}>{t('Na otwartej wyspie · {n} z {max}', { n: tiles.length, max: ISLAND_MAX })}</T>
      <View ref={islandRef} collapsable={false} onLayout={() => measure(islandRef, islandRect)} style={[styles.grid, styles.gridPad]}>
        {tiles.map((k, i) => (
          <DragTile key={k} k={k} where="island" width={tileW} index={i} jiggle onTap={tap} onStart={start} onDrop={drop} gx={gx} gy={gy} hidden={dragging?.key === k} />
        ))}
        {room ? (
          <View style={[styles.slot, { width: tileW }, dragging?.from === 'drawer' ? styles.slotHot : null]}>
            <T style={styles.slotText}>{t('Upuść tutaj')}</T>
          </View>
        ) : null}
      </View>
      <T variant="label" style={[styles.label, { marginTop: space.sm }]}>{t('Do dodania – „+” albo przytrzymaj i przeciągnij w górę')}</T>
      <View ref={drawerRef} collapsable={false} onLayout={() => measure(drawerRef, drawerRect)} style={[styles.grid, styles.gridPad]}>
        {free.length ? free.map((k) => (
          <DragTile key={k} k={k} where="drawer" width={tileW} onTap={tap} onStart={start} onDrop={drop} gx={gx} gy={gy} hidden={dragging?.key === k} disabled={!room} />
        )) : <T style={styles.hint}>{t('Wszystko jest już w wyspie.')}</T>}
      </View>
    </View>
  );

  const body = (
    <View style={styles.fill}>
      <Pressable accessibilityLabel={t('Zamknij bez zmian')} onPress={onClose} style={[StyleSheet.absoluteFill, styles.scrim]} />
      <View pointerEvents="box-none" style={[styles.fill, { paddingTop: insets.top + space.sm, alignItems: 'center' }]}>
        {preview}
        <View pointerEvents="box-none" style={[styles.titleRow, { width: rowW }]}>
          <View style={{ flex: 1 }}>
            <T style={styles.title}>{t('Edytujesz wyspę')}</T>
            <T style={styles.subtitle}>{t('Dotknij tego, co chcesz zmienić')}</T>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Gotowe')} onPress={done} style={({ pressed }) => [styles.doneWrap, pressed ? { opacity: 0.8 } : null]}>
            <LinearGradient colors={[colors.accent2, colors.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.done}>
              <T style={styles.doneText}>{t('Gotowe')}</T>
            </LinearGradient>
          </Pressable>
        </View>
        <View style={{ flex: 1 }} pointerEvents="none" />
        <GlassCard padded={false} style={[styles.sheet, { width: sheetW, maxHeight: H * 0.62, paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          <View style={styles.handle} />
          <View accessibilityRole="tablist" style={styles.tabs}>
            {TABS.map((o) => {
              const on = tab === o.key;
              return (
                <Pressable key={o.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t(o.title)} onPress={() => setTab(o.key)}
                  style={[styles.tab, on ? styles.tabOn : null]}>
                  <T style={[styles.tabText, on ? { color: colors.text } : null]}>{t(o.title)}</T>
                </Pressable>
              );
            })}
          </View>
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingTop: space.md, paddingBottom: space.xs }} showsVerticalScrollIndicator={false}
            scrollEnabled={!dragging} onScroll={() => { measure(islandRef, islandRect); measure(drawerRef, drawerRect); }} scrollEventThrottle={100}>
            {tab === 'pill' ? pillTab : tab === 'bub' ? bubTab : tilesTab}
          </ScrollView>
        </GlassCard>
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

/** Przełącznik segmentowy jak na iPhonie. */
function Segmented<V extends string | number>({ value, options, onChange, style, width }: {
  value: V; options: { value: V; label: string; a11y?: string }[]; onChange: (v: V) => void; style?: object; width?: number;
}) {
  return (
    <View accessibilityRole="radiogroup" style={[styles.seg, style]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} accessibilityRole="radio" accessibilityLabel={t(o.a11y ?? o.label)} accessibilityState={{ selected: on }} onPress={() => onChange(o.value)}
            style={[styles.segItem, width ? { width } : { flex: 1 }, on ? styles.tabOn : null]}>
            <T style={[styles.tabText, on ? { color: colors.text } : null]}>{t(o.label)}</T>
          </Pressable>
        );
      })}
    </View>
  );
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

const styles = StyleSheet.create({
  fixed: { position: 'fixed' as 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000 },
  fill: { flex: 1 },
  scrim: { backgroundColor: 'rgba(10,4,8,0.78)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: BUBBLE_GAP },
  pillWrap: { height: PILL_H, borderRadius: PILL_H / 2 },
  pill: { flex: 1, borderRadius: PILL_H / 2, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md },
  pillText: { flex: 1, textAlign: 'right', fontFamily: font.semibold, fontSize: 15, color: colors.text },
  slotHit: { position: 'absolute', top: 0, height: PILL_H, borderRadius: PILL_H / 2 },
  on: Platform.select({
    web: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.accent, outlineOffset: 3, boxShadow: '0 0 18px rgba(255,107,181,0.75)' } as object,
    default: { borderWidth: 2, borderColor: colors.accent },
  })!,
  num: { position: 'absolute', top: -8, alignSelf: 'center', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(58,26,42,0.95)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' },
  numStatic: { position: 'relative', top: 0, width: 26, height: 26, borderRadius: 13 },
  numOn: { backgroundColor: colors.accent, borderColor: '#fff' },
  numText: { fontFamily: font.bold, fontSize: 12, lineHeight: 14, color: colors.text },
  pointers: { flexDirection: 'row', justifyContent: 'space-between', gap: BUBBLE_GAP, marginTop: 6 },
  pointer: { fontFamily: font.semibold, fontSize: MICRO, lineHeight: 14, color: colors.textMuted, textAlign: 'center' },
  openWrap: { marginTop: space.sm, borderRadius: 20 },
  openBar: { height: 40, borderRadius: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  openText: { fontFamily: font.semibold, fontSize: 14, color: colors.text },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg },
  title: { fontFamily: font.bold, fontSize: type.title.fontSize, lineHeight: type.title.lineHeight, color: colors.text },
  subtitle: { fontSize: type.caption.fontSize, lineHeight: type.caption.lineHeight, color: colors.textMuted },
  doneWrap: { borderRadius: 18, overflow: 'hidden' },
  done: { height: 36, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontFamily: font.bold, fontSize: 15, color: colors.textOnAccent },
  sheet: { borderTopLeftRadius: 32, borderTopRightRadius: 32, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingHorizontal: space.lg, paddingTop: space.md },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)', marginBottom: space.md },
  tabs: { flexDirection: 'row', padding: 3, gap: 3, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  tab: { flex: 1, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: 'rgba(255,125,176,0.34)' },
  tabText: { fontFamily: font.semibold, fontSize: 14, color: colors.textMuted },
  seg: { flexDirection: 'row', padding: 3, gap: 3, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  segItem: { height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  segRow: { flexDirection: 'row', gap: space.sm },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', backgroundColor: 'rgba(255,255,255,0.06)' },
  rowTitle: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
  rowSub: { fontSize: type.caption.fontSize, lineHeight: type.caption.lineHeight, color: colors.textMuted },
  rowValue: { fontFamily: font.semibold, fontSize: 15, color: '#FFB3D1', flexShrink: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingLeft: space.xs },
  chip: { height: 36, paddingHorizontal: space.md, borderRadius: 18, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', backgroundColor: 'rgba(255,255,255,0.08)' },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { borderColor: colors.accent, backgroundColor: 'rgba(255,125,176,0.28)' },
  chipText: { fontFamily: font.semibold, fontSize: 13, color: colors.text },
  order: { width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(58,26,42,0.95)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)', alignItems: 'center', justifyContent: 'center' },
  orderText: { fontFamily: font.bold, fontSize: MICRO, color: colors.text },
  label: { color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  gridPad: { paddingTop: 6, paddingLeft: 6 },
  tile: { height: TILE_H, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 2 },
  tileLabel: { fontFamily: font.semibold, fontSize: 12, lineHeight: 15, color: colors.text, textAlign: 'center' },
  badge: { position: 'absolute', top: -6, left: -6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(60,40,50,0.95)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
  badgeAdd: { backgroundColor: '#FF5FA2' },
  slot: { height: TILE_H, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.accent, backgroundColor: 'rgba(255,125,176,0.12)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  slotHot: { backgroundColor: 'rgba(255,125,176,0.3)', borderColor: '#FFC2DA' },
  slotText: { fontFamily: font.semibold, fontSize: 12, lineHeight: 15, color: '#FFC2DA', textAlign: 'center' },
  hint: { fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
  ghost: { position: 'absolute', left: 0, top: 0, zIndex: 10, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 14 } },
});
