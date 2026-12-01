import { Switch, View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

/** Fila con texto y un interruptor accesible. */
export function SwitchRow({
  label,
  description,
  value,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 48,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{label}</Text>
        {description ? (
          <Text variant="small" muted>
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: t.palette.pink, false: t.colors.border }}
        thumbColor={t.palette.white}
      />
    </View>
  );
}

/** Mensaje de error de formulario o de servidor. */
export function FormError({ message }: { message?: string | null }) {
  const t = useTheme();
  if (!message) return null;
  return (
    <Text color={t.colors.danger} accessibilityRole="alert" accessibilityLiveRegion="polite">
      {message}
    </Text>
  );
}
