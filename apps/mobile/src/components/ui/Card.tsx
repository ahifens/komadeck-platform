import { View, type ViewProps } from 'react-native';
import { useTheme } from '@/theme';

/** Tarjeta con radio de 20 px (token `radius.card`). */
export function Card({ style, ...props }: ViewProps) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: t.colors.surface,
          borderRadius: t.radius.card,
          borderWidth: 1,
          borderColor: t.colors.border,
          padding: t.spacing[5],
        },
        style,
      ]}
      {...props}
    />
  );
}
