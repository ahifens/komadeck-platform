import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Text } from './Text';

export function Checkbox({
  checked,
  onChange,
  label,
  error,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: React.ReactNode;
  error?: string;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        onPress={() => onChange(!checked)}
        style={styles.row}
        hitSlop={8}
      >
        <View
          style={[
            styles.box,
            {
              borderColor: error ? t.colors.danger : t.colors.borderStrong,
              backgroundColor: checked ? t.colors.text : 'transparent',
            },
          ]}
        >
          {checked ? <Ionicons name="checkmark" size={16} color={t.colors.background} /> : null}
        </View>
        <View style={{ flex: 1 }}>
          {typeof label === 'string' ? <Text variant="small">{label}</Text> : label}
        </View>
      </Pressable>
      {error ? (
        <Text variant="small" color={t.colors.danger}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
