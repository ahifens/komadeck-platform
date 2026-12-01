import { Pressable, StyleSheet } from 'react-native';
import { minTouchTarget } from '@komadeck/shared/tokens';
import { useTheme } from '@/theme';
import { Text } from './Text';

/** Etiqueta/filtro en forma de píldora. Seleccionable si recibe onPress. */
export function Pill({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={onPress ? { selected: !!selected } : undefined}
      hitSlop={6}
      style={[
        styles.pill,
        {
          borderRadius: t.radius.pill,
          borderColor: selected ? t.colors.text : t.colors.border,
          backgroundColor: selected ? t.colors.text : t.colors.surface,
        },
      ]}
    >
      <Text variant="label" color={selected ? t.colors.background : t.colors.text}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderWidth: 2,
    paddingHorizontal: 14,
    paddingVertical: 6,
    minHeight: minTouchTarget - 8,
    justifyContent: 'center',
  },
});
