import { View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { colors } from '../theme/tokens';

export type IconName =
  | 'card' | 'chat' | 'list' | 'person' | 'star' | 'shield' | 'settings' | 'sun' | 'heart' | 'x'
  | 'chevron-down' | 'chevron-up' | 'chevron-right' | 'chevron-left' | 'send' | 'more' | 'spark' | 'undo' | 'info' | 'camera' | 'trash'
  | 'mic' | 'play' | 'pause' | 'share' | 'calendar' | 'bug' | 'bulb' | 'hand' | 'alert' | 'key' | 'plus' | 'minus' | 'drop' | 'pencil';

/** Proste, cienkie ikony liniowe (SVG), spójne z konturowym logo. */
export function Icon({ name, size = 22, color = colors.text, strokeWidth = 1.8, filled }: { name: IconName; size?: number; color?: string; strokeWidth?: number; filled?: boolean }) {
  const p = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: filled ? color : 'none' };
  // Owijka View (position: relative) – na webie inaczej szklane tło (absolute) przykrywa ikonę.
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {name === 'card' && (<><Rect x="5" y="3" width="14" height="18" rx="2.5" {...p} /><Line x1="9" y1="12" x2="15" y2="12" {...p} /><Line x1="9" y1="16" x2="13" y2="16" {...p} /></>)}
      {name === 'chat' && <Path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" {...p} />}
      {name === 'list' && (<><Line x1="4" y1="7" x2="20" y2="7" {...p} /><Line x1="4" y1="12" x2="16" y2="12" {...p} /><Line x1="4" y1="17" x2="12" y2="17" {...p} /></>)}
      {name === 'person' && (<><Circle cx="12" cy="8" r="4" {...p} /><Path d="M4.5 21c.6-4 3.8-6.5 7.5-6.5s6.9 2.5 7.5 6.5" {...p} /></>)}
      {name === 'star' && <Path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" {...p} />}
      {name === 'shield' && (<><Path d="M12 3l7.5 3v5.5c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V6z" {...p} /><Path d="M8.8 12l2.2 2.2 4.2-4.4" {...p} /></>)}
      {name === 'settings' && (<><Circle cx="12" cy="12" r="3.2" {...p} />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return <Line key={a} x1={12 + Math.cos(r) * 6} y1={12 + Math.sin(r) * 6} x2={12 + Math.cos(r) * 8.6} y2={12 + Math.sin(r) * 8.6} {...p} />; })}</>)}
      {name === 'sun' && (<><Circle cx="12" cy="12" r="4.2" fill={color} stroke="none" />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return <Line key={a} x1={12 + Math.cos(r) * 6.6} y1={12 + Math.sin(r) * 6.6} x2={12 + Math.cos(r) * 9.4} y2={12 + Math.sin(r) * 9.4} {...p} />; })}</>)}
      {name === 'heart' && <Path d="M12 20s-7.5-4.6-9-9.6C2 6.9 4.4 4.5 7.2 4.5c2 0 3.6 1.2 4.8 3 1.2-1.8 2.8-3 4.8-3 2.8 0 5.2 2.4 4.2 5.9-1.5 5-9 9.6-9 9.6z" {...p} />}
      {name === 'x' && (<><Line x1="6.5" y1="6.5" x2="17.5" y2="17.5" {...p} /><Line x1="17.5" y1="6.5" x2="6.5" y2="17.5" {...p} /></>)}
      {name === 'plus' && (<><Line x1="12" y1="5" x2="12" y2="19" {...p} /><Line x1="5" y1="12" x2="19" y2="12" {...p} /></>)}
      {name === 'minus' && <Line x1="6" y1="12" x2="18" y2="12" {...p} />}
      {name === 'chevron-down' && <Path d="M7 10l5 5 5-5" {...p} />}
      {name === 'chevron-up' && <Path d="M7 14l5-5 5 5" {...p} />}
      {name === 'chevron-right' && <Path d="M10 7l5 5-5 5" {...p} />}
      {name === 'chevron-left' && <Path d="M14 7l-5 5 5 5" {...p} />}
      {name === 'send' && <Path d="M4 12l16-7-6 16-2.5-6.5z" {...p} />}
      {name === 'more' && (<><Circle cx="6" cy="12" r="1.3" fill={color} stroke="none" /><Circle cx="12" cy="12" r="1.3" fill={color} stroke="none" /><Circle cx="18" cy="12" r="1.3" fill={color} stroke="none" /></>)}
      {name === 'undo' && (<><Path d="M8 8H4V4" {...p} fill="none" /><Path d="M4.6 8a8 8 0 1 1-.3 7.4" {...p} fill="none" /></>)}
      {name === 'info' && (<><Circle cx="12" cy="12" r="9" {...p} /><Line x1="12" y1="11" x2="12" y2="16.5" {...p} /><Circle cx="12" cy="7.6" r="1.1" fill={color} stroke="none" /></>)}
      {name === 'camera' && (<><Path d="M3.5 8.8a2.3 2.3 0 0 1 2.3-2.3h2.1l1.5-2.2h5.2l1.5 2.2h2.1a2.3 2.3 0 0 1 2.3 2.3v8.4a2.3 2.3 0 0 1-2.3 2.3H5.8a2.3 2.3 0 0 1-2.3-2.3z" {...p} /><Circle cx="12" cy="12.9" r="3.6" {...p} /><Circle cx="17.3" cy="9.4" r="0.9" fill={color} stroke="none" /></>)}
      {name === 'trash' && (<><Line x1="4.5" y1="7" x2="19.5" y2="7" {...p} /><Path d="M9.5 7V4.8h5V7" {...p} /><Path d="M6.5 7l.9 12.2a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5L17.5 7" {...p} /><Line x1="10.3" y1="10.8" x2="10.3" y2="16.8" {...p} /><Line x1="13.7" y1="10.8" x2="13.7" y2="16.8" {...p} /></>)}
      {name === 'mic' && (<><Rect x="9" y="3" width="6" height="11" rx="3" {...p} /><Path d="M5.5 11a6.5 6.5 0 0 0 13 0" {...p} /><Line x1="12" y1="17.5" x2="12" y2="21" {...p} /></>)}
      {name === 'play' && <Path d="M8 5.5v13l10.5-6.5z" {...p} fill={color} />}
      {name === 'pause' && (<><Rect x="7" y="5.5" width="3.4" height="13" rx="1" fill={color} stroke="none" /><Rect x="13.6" y="5.5" width="3.4" height="13" rx="1" fill={color} stroke="none" /></>)}
      {name === 'share' && (<><Path d="M12 15V3.5" {...p} /><Path d="M7.5 8L12 3.5 16.5 8" {...p} /><Path d="M6 11.5H5a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 5 20.5h14a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5h-1" {...p} /></>)}
      {name === 'bug' && (<><Rect x="7" y="7.5" width="10" height="12.5" rx="5" {...p} /><Path d="M9.5 7.6a2.5 2.5 0 0 1 5 0" {...p} /><Line x1="12" y1="11" x2="12" y2="20" {...p} /><Line x1="7" y1="13" x2="3.5" y2="12" {...p} /><Line x1="17" y1="13" x2="20.5" y2="12" {...p} /><Line x1="7.2" y1="17" x2="4" y2="19" {...p} /><Line x1="16.8" y1="17" x2="20" y2="19" {...p} /><Line x1="9.5" y1="5.5" x2="8" y2="3.5" {...p} /><Line x1="14.5" y1="5.5" x2="16" y2="3.5" {...p} /></>)}
      {name === 'calendar' && (<><Rect x="3.5" y="5" width="17" height="15.5" rx="2.5" {...p} /><Line x1="3.5" y1="10" x2="20.5" y2="10" {...p} /><Line x1="8" y1="3" x2="8" y2="7" {...p} /><Line x1="16" y1="3" x2="16" y2="7" {...p} /></>)}
      {name === 'spark' && <Path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18" {...p} />}
      {name === 'drop' && (<><Path d="M12 3c3.5 4.2 6 7.6 6 10.6A6 6 0 0 1 6 13.6C6 10.6 8.5 7.2 12 3z" {...p} /><Path d="M9.2 14.2a3 3 0 0 0 2.6 2.6" {...p} /></>)}
      {name === 'pencil' && (<><Path d="M4 20h4L19 9l-4-4L4 16z" {...p} /><Path d="M14 6l4 4" {...p} /></>)}
      {name === 'bulb' && (<><Path d="M9 18h6M10 21h4" {...p} /><Path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" {...p} /></>)}
      {name === 'hand' && <Path d="M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V11M16 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-3l-2.5-4a1.5 1.5 0 0 1 2.5-1.6L7 14" {...p} />}
      {name === 'alert' && (<><Path d="M10.3 4.5a2 2 0 0 1 3.4 0l7.4 13a2 2 0 0 1-1.7 3H4.6a2 2 0 0 1-1.7-3z" {...p} /><Line x1="12" y1="9.5" x2="12" y2="13.5" {...p} /><Circle cx="12" cy="16.8" r="1.1" fill={color} stroke="none" /></>)}
      {name === 'key' && (<><Circle cx="8" cy="15" r="4.2" {...p} /><Path d="M11 12l8.5-8.5M16.5 6.5l2.2 2.2M14 9l2 2" {...p} /></>)}
    </Svg>
    </View>
  );
}
