import { Text as RNText, StyleSheet, type TextProps } from 'react-native';
import { colors, font, type } from '../theme/tokens';
import { usePalette } from '../theme/palette';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'muted' | 'label' | 'small';

const styles = StyleSheet.create({
  display: { fontFamily: font.black, fontSize: 56, letterSpacing: 8, color: colors.text },
  title: { fontFamily: font.bold, fontSize: type.screen.fontSize, lineHeight: type.screen.lineHeight, letterSpacing: -0.6, color: colors.text },
  heading: { fontFamily: font.semibold, ...type.title, color: colors.text },
  body: { fontFamily: font.regular, ...type.body, color: colors.text },
  muted: { fontFamily: font.regular, ...type.small, color: colors.textMuted },
  label: { fontFamily: font.semibold, fontSize: type.caption.fontSize, letterSpacing: 2.6, textTransform: 'uppercase', color: colors.textMuted },
  small: { fontFamily: font.regular, ...type.caption, color: colors.textMuted },
});

const MUTED: Variant[] = ['muted', 'label', 'small'];

export function T({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  const p = usePalette();
  const themed = { color: MUTED.includes(variant) ? p.textMuted : p.text, ...(p.headingFont && (variant === 'title' || variant === 'display') ? { fontFamily: p.headingFont, fontWeight: '700' as const } : null) };
  return <RNText {...rest} style={[styles[variant], themed, style]} maxFontSizeMultiplier={1.6} />;
}
