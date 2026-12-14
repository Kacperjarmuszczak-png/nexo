import { useRef, type ComponentRef } from 'react';
import { View, type GestureResponderEvent } from 'react-native';
import { usePalette } from '../theme/palette';
import { radius } from '../theme/tokens';

const THUMB = 26;

/**
 * Prosty suwak (14.12.2026, „Liquid Glass”): przeciąganie albo dotknięcie toru, dla czytników ekranu `adjustable`
 * (przesunięcie w górę / w dół zmienia o `step`). Bez zewnętrznej biblioteki – działa tak samo na webie i w aplikacji.
 */
export function Slider({ value, min, max, step, onChange, label }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string }) {
  const p = usePalette();
  const track = useRef<ComponentRef<typeof View>>(null);
  const box = useRef({ x: 0, w: 1 });
  const snap = (v: number) => {
    const s = Math.round((v - min) / step) * step + min;
    return Math.min(max, Math.max(min, Number(s.toFixed(4))));
  };
  const fromX = (pageX: number) => {
    const { x, w } = box.current;
    onChange(snap(min + ((pageX - x - THUMB / 2) / Math.max(1, w - THUMB)) * (max - min)));
  };
  const grant = (e: GestureResponderEvent) => {
    const pageX = e.nativeEvent.pageX;
    track.current?.measureInWindow((x: number, _y: number, w: number) => { box.current = { x, w }; fromX(pageX); });
  };
  const frac = (value - min) / (max - min);
  return (
    <View
      ref={track}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(snap(value + (e.nativeEvent.actionName === 'increment' ? step : -step)))}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={grant}
      onResponderMove={(e) => fromX(e.nativeEvent.pageX)}
      style={{ height: 36, justifyContent: 'center', touchAction: 'none' } as object}
    >
      <View style={{ height: 6, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.18)', marginHorizontal: THUMB / 2 }}>
        <View style={{ height: 6, width: `${frac * 100}%`, borderRadius: radius.pill, backgroundColor: p.accent }} />
      </View>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute', left: `${frac * 100}%`, marginLeft: -frac * THUMB, width: THUMB, height: THUMB, borderRadius: THUMB / 2,
          backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
        }}
      />
    </View>
  );
}
