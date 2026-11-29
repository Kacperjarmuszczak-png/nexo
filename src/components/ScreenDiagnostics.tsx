import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { isStandaloneApp, screenHeight } from '../lib/webViewportFix';
import { GlassCard } from './GlassCard';
import { T } from './Text';

/** Pomiar elementu CSS (np. 100lvh, env(safe-area-inset-top)) w pikselach. */
function probe(css: string): number {
  const el = document.createElement('div');
  el.style.cssText = `position:absolute;top:0;left:0;width:0;visibility:hidden;pointer-events:none;${css}`;
  document.body.appendChild(el);
  const h = el.getBoundingClientRect().height;
  el.remove();
  return Math.round(h);
}

function measure(): string[] {
  const html = document.documentElement.getBoundingClientRect().height;
  const body = document.body.getBoundingClientRect().height;
  return [
    `Tryb aplikacji: ${isStandaloneApp() ? 'tak' : 'nie'} · klasa nexo-sa: ${document.documentElement.classList.contains('nexo-sa') ? 'tak' : 'nie'}`,
    `Ekran: ${screenHeight()} · okno (innerHeight): ${window.innerHeight}`,
    `html: ${Math.round(html)} · body: ${Math.round(body)} · html styl: ${document.documentElement.style.height || '—'}`,
    `100lvh: ${probe('height:100vh;height:100lvh')} · 100dvh: ${probe('height:100vh;height:100dvh')}`,
    `Wcięcia: góra ${probe('height:env(safe-area-inset-top,0px)')} · dół ${probe('height:env(safe-area-inset-bottom,0px)')}`,
  ];
}

/** Ustawienia → wymiary ekranu (tylko web). Pomaga sprawdzić pusty pas na dole w aplikacji z ekranu początkowego. */
export function ScreenDiagnostics() {
  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const update = () => setLines(measure());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  if (Platform.OS !== 'web' || lines.length === 0) return null;
  return (
    <GlassCard style={{ gap: 4 }}>
      <T variant="label">Wymiary ekranu</T>
      {lines.map((l) => <T key={l} variant="small">{l}</T>)}
    </GlassCard>
  );
}
