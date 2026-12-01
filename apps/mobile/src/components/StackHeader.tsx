import { Stack } from 'expo-router';
import { useTheme } from '@/theme';

/** Stack con cabecera nativa en los colores de la marca. */
export function ThemedStack() {
  const t = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerBackTitle: 'Atrás',
        headerTintColor: t.colors.text,
        headerTitleStyle: { fontFamily: t.fonts.displayBold },
        headerStyle: { backgroundColor: t.colors.background },
        contentStyle: { backgroundColor: t.colors.background },
      }}
    />
  );
}
