import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { minTouchTarget } from '@komadeck/shared/tokens';
import { useTheme } from '@/theme';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

/**
 * Botón en píldora. `primary` lleva el gradiente de marca: úsalo SOLO una vez por pantalla.
 * El texto sobre el gradiente va en Tinta (contraste ≥ 5.3:1).
 */
export function Button({
  title,
  variant = 'secondary',
  loading,
  disabled,
  icon,
  style,
  ...props
}: Omit<PressableProps, 'children'> & {
  title: string;
  variant?: Variant;
  loading?: boolean;
  icon?: React.ReactNode;
}) {
  const t = useTheme();
  const isDisabled = disabled || loading;
  const fg =
    variant === 'primary'
      ? t.gradient.onGradient
      : variant === 'danger'
        ? t.colors.danger
        : variant === 'ghost'
          ? t.colors.accentText
          : t.colors.text;

  const content = (
    <View style={styles.row}>
      {loading ? <ActivityIndicator color={fg} /> : icon}
      <Text variant="bodyStrong" color={fg} style={{ fontFamily: t.fonts.displayBold }}>
        {title}
      </Text>
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      style={(state) => [
        styles.base,
        { borderRadius: t.radius.pill, opacity: isDisabled ? 0.55 : state.pressed ? 0.85 : 1 },
        variant === 'secondary' && {
          borderWidth: 2,
          borderColor: t.colors.borderStrong,
          backgroundColor: t.colors.surface,
        },
        variant === 'danger' && { borderWidth: 2, borderColor: t.colors.danger },
        typeof style === 'function' ? style(state) : style,
      ]}
      {...props}
    >
      {variant === 'primary' ? (
        <LinearGradient
          colors={[t.gradient.from, t.gradient.to]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.fill, { borderRadius: t.radius.pill }]}
        >
          {content}
        </LinearGradient>
      ) : (
        <View style={styles.fill}>{content}</View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: minTouchTarget + 8, overflow: 'hidden' },
  fill: { flex: 1, paddingHorizontal: 24, paddingVertical: 14, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
