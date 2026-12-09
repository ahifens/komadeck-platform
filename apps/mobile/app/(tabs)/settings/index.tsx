import { Alert, Linking, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, router, type Href } from 'expo-router';
import { Button, Card, Screen, Text } from '@/components/ui';
import { env } from '@/lib/env';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

type Row = { icon: keyof typeof Ionicons.glyphMap; label: string; description: string; href: Href };

export default function SettingsScreen() {
  const t = useTheme();
  const { business, session, signOut, isManager } = useAuth();
  const managerRows: Row[] = [
    {
      icon: 'storefront-outline',
      label: 'Perfil del negocio',
      description: 'Nombre, dirección, logo, portada y contacto',
      href: '/settings/profile',
    },
    {
      icon: 'color-palette-outline',
      label: 'Fondo de tu página',
      description: 'Elige un color o sube tu propia imagen',
      href: '/settings/background',
    },
    {
      icon: 'share-social-outline',
      label: 'Redes',
      description: 'Enlaces y publicación automática',
      href: '/settings/networks',
    },
  ];
  const rows: Row[] = [
    // Perfil y redes solo para dueño y administradores.
    ...(isManager ? managerRows : []),
    {
      icon: 'people-circle-outline',
      label: 'Equipo',
      description: isManager
        ? 'Invita a tus empleados y gestiona sus permisos'
        : 'Quién trabaja contigo',
      href: '/settings/team',
    },
    {
      icon: 'shield-checkmark-outline',
      label: 'Seguridad',
      description: 'Verificación en dos pasos y contraseña',
      href: '/settings/security',
    },
    {
      icon: 'notifications-outline',
      label: 'Notificaciones',
      description: 'Qué avisos quieres recibir',
      href: '/settings/notifications',
    },
  ];

  function confirmSignOut() {
    Alert.alert('Cerrar sesión', '¿Seguro que quieres salir?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Ajustes' }} />
      <Card style={{ padding: 0 }}>
        {rows.map((r, i) => (
          <Pressable
            key={r.label}
            accessibilityRole="button"
            onPress={() => router.push(r.href)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              padding: 16,
              borderTopWidth: i ? 1 : 0,
              borderColor: t.colors.border,
            }}
          >
            <Ionicons name={r.icon} size={22} color={t.colors.text} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{r.label}</Text>
              <Text variant="small" muted>
                {r.description}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={t.colors.textMuted} />
          </Pressable>
        ))}
      </Card>

      <Card style={{ gap: 4 }}>
        <Text variant="h3">Cuenta</Text>
        <Text muted>{session?.user.email}</Text>
        <Text
          variant="small"
          color={t.colors.accentText}
          accessibilityRole="link"
          onPress={() => Linking.openURL(`${env.webUrl}/privacidad`)}
          style={{ marginTop: 8 }}
        >
          Política de privacidad
        </Text>
      </Card>

      <Text variant="small" muted style={{ textAlign: 'center' }}>
        {business?.name} · KomaDeck 0.1
      </Text>
      <Button title="Cerrar sesión" variant="danger" onPress={confirmSignOut} />
    </Screen>
  );
}
