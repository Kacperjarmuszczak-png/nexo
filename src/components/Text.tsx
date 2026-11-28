import { Text as RNText, StyleSheet, type TextProps } from 'react-native';
import { colors, font } from '../theme/tokens';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'muted' | 'label' | 'small';

const styles = StyleSheet.create({
  display: { fontFamily: font.black, fontSize: 56, letterSpacing: 8, color: colors.text },
  title: { fontFamily: font.bold, fontSize: 30, lineHeight: 36, color: colors.text },
  heading: { fontFamily: font.semibold, fontSize: 20, lineHeight: 26, color: colors.text },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.text },
  muted: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.textMuted },
  label: { fontFamily: font.semibold, fontSize: 13, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.accent2 },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
});

export function T({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  return <RNText {...rest} style={[styles[variant], style]} maxFontSizeMultiplier={1.6} />;
}
