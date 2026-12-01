import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '@/theme';

type Variant = 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'small' | 'label';

export function Text({
  variant = 'body',
  muted,
  color,
  style,
  ...props
}: TextProps & { variant?: Variant; muted?: boolean; color?: string }) {
  const t = useTheme();
  const map = {
    h1: { fontFamily: t.fonts.displayBold, fontSize: t.fontSize['3xl'], lineHeight: 42 },
    h2: { fontFamily: t.fonts.displayBold, fontSize: t.fontSize['2xl'], lineHeight: 34 },
    h3: { fontFamily: t.fonts.displayBold, fontSize: t.fontSize.lg, lineHeight: 24 },
    body: { fontFamily: t.fonts.body, fontSize: t.fontSize.base, lineHeight: 24 },
    bodyStrong: { fontFamily: t.fonts.bodySemibold, fontSize: t.fontSize.base, lineHeight: 24 },
    small: { fontFamily: t.fonts.body, fontSize: t.fontSize.sm, lineHeight: 20 },
    label: { fontFamily: t.fonts.bodyMedium, fontSize: t.fontSize.sm, lineHeight: 20 },
  } as const;
  const isHeading = variant.startsWith('h');
  return (
    <RNText
      accessibilityRole={isHeading ? 'header' : undefined}
      maxFontSizeMultiplier={1.6}
      style={[
        map[variant],
        { color: color ?? (muted ? t.colors.textMuted : t.colors.text) },
        style,
      ]}
      {...props}
    />
  );
}
