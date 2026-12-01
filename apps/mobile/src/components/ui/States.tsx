import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Text } from './Text';
import { Button } from './Button';

/** Estado de carga a pantalla completa. */
export function LoadingState({ label = 'Cargando…' }: { label?: string }) {
  const t = useTheme();
  return (
    <View style={styles.center} accessibilityLiveRegion="polite" accessibilityLabel={label}>
      <ActivityIndicator size="large" color={t.colors.accent} />
      <Text muted>{label}</Text>
    </View>
  );
}

/** Estado vacío con icono, texto y acción opcional. */
export function EmptyState({
  icon = 'sparkles-outline',
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const t = useTheme();
  return (
    <View style={styles.center}>
      <View
        style={[
          styles.iconWrap,
          { backgroundColor: t.colors.surface, borderColor: t.colors.border },
        ]}
      >
        <Ionicons name={icon} size={32} color={t.colors.accent} />
      </View>
      <Text variant="h3" style={styles.text}>
        {title}
      </Text>
      {description ? (
        <Text muted style={styles.text}>
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

/** Estado de error con botón de reintento. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useTheme();
  return (
    <View style={styles.center} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={40} color={t.colors.danger} />
      <Text variant="h3" style={styles.text}>
        Algo ha fallado
      </Text>
      <Text muted style={styles.text}>
        {message}
      </Text>
      {onRetry ? <Button title="Reintentar" onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { textAlign: 'center', maxWidth: 320 },
});
