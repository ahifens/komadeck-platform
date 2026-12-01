import { Linking, View } from 'react-native';
import { Button, Card, Logo, Screen, Text } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { env } from '@/lib/env';
import { useTheme } from '@/theme';

export default function HomeScreen() {
  const t = useTheme();
  const { business, session } = useAuth();
  const firstName = String(session?.user.user_metadata?.full_name ?? '').split(' ')[0];
  if (!business) return null;
  const publicUrl = `${env.webUrl.replace(/\/$/, '')}/${business.slug}`;

  return (
    <Screen edges={['top']}>
      <Logo size={32} />
      <Text variant="h1">Hola{firstName ? `, ${firstName}` : ''} 👋</Text>

      {business.is_demo ? (
        <Card style={{ borderColor: t.colors.warning }}>
          <Text variant="small" color={t.colors.warning}>
            Estás usando un negocio de demostración. Los datos son ficticios.
          </Text>
        </Card>
      ) : null}

      <Card style={{ gap: 8 }}>
        <Text variant="h3">{business.name}</Text>
        <Text muted>{[business.sector, business.city].filter(Boolean).join(' · ')}</Text>
        <Text
          color={t.colors.accentText}
          accessibilityRole="link"
          onPress={() => Linking.openURL(publicUrl)}
        >
          {publicUrl.replace(/^https?:\/\//, '')}
        </Text>
      </Card>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Card style={{ flex: 1 }}>
          <Text variant="small" muted>
            Mensajes sin leer
          </Text>
          <Text variant="h2">—</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Text variant="small" muted>
            Clientes nuevos
          </Text>
          <Text variant="h2">—</Text>
        </Card>
      </View>
      <Text variant="small" muted>
        El resumen de mensajes, clientes y trabajos se activará al conectar esas secciones.
      </Text>

      <Button title="Ver mi página" variant="primary" onPress={() => Linking.openURL(publicUrl)} />
    </Screen>
  );
}
