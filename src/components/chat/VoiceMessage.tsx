import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Icon } from '../Icon';
import { T } from '../Text';
import { colors, font } from '../../theme/tokens';
import { formatMs } from '../../lib/voice';
import { t } from '../../i18n';

/** Wiadomość głosowa w dymku (8.12.2026): ▶/❚❚, pasek postępu, czas. Odtwarzanie przez <audio> przeglądarki. */
export function VoiceMessage({ url, ms, mine }: { url?: string | null; ms: number; mine: boolean }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const ink = mine ? colors.textOnAccent : colors.text;

  useEffect(() => () => { audio.current?.pause(); }, []);

  const toggle = () => {
    if (Platform.OS !== 'web' || !url) return;
    if (!audio.current) {
      const a = new Audio(url);
      a.ontimeupdate = () => setPos(a.currentTime * 1000);
      a.onended = () => { setPlaying(false); setPos(0); };
      a.onpause = () => setPlaying(false);
      a.onplay = () => setPlaying(true);
      audio.current = a;
    }
    if (audio.current.paused) void audio.current.play().catch(() => setPlaying(false));
    else audio.current.pause();
  };

  const progress = ms > 0 ? Math.min(1, pos / ms) : 0;
  return (
    <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={playing ? t('Zatrzymaj wiadomość głosową') : t('Odtwórz wiadomość głosową ({time})', { time: formatMs(ms) })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 180 }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: mine ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.14)' }}>
        <Icon name={playing ? 'pause' : 'play'} size={16} color={ink} />
      </View>
      <View style={{ flex: 1, height: 22, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        {BARS.map((h, i) => (
          <View key={i} style={{ flex: 1, height: h, borderRadius: 2, backgroundColor: ink, opacity: i / BARS.length < progress ? 1 : 0.35 }} />
        ))}
      </View>
      <T style={{ color: ink, fontFamily: font.semibold, fontSize: 13, minWidth: 34, textAlign: 'right' }}>{formatMs(playing || pos ? pos : ms)}</T>
    </Pressable>
  );
}

/** Stały „kształt fali” – bez analizy nagrania, tylko dla oka. */
const BARS = [6, 10, 16, 12, 20, 14, 8, 18, 22, 12, 9, 16, 20, 11, 7, 14, 18, 10, 6, 12];
