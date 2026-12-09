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
  // Panel de administración (dueño y administradores): cada pantalla pide el PIN de 6 números.
  const adminRows: Row[] = [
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
    {
      icon: 'people-circle-outline',
      label: 'Equipo',
      description: 'Invitar, expulsar y cambiar permisos',
      href: '/settings/team',
    },
    {
      icon: 'wallet-outline',
      label: 'Facturación y cobros',
      description: 'Datos fiscales, IVA y conectar Stripe',
      href: '/settings/billing',
    },
  ];
  const rows: Row[] = [
    ...(isManager
      ? []
      : [
          {
            icon: 'people-circle-outline' as const,
            label: 'Equipo',
            description: 'Quién trabaja contigo',
            href: '/settings/team' as Href,
          },
        ]),
    {
      icon: 'receipt-outline',
      label: 'Facturas y señales',
      description: 'Lo emitido, lo cobrado y lo pendiente',
      href: '/settings/invoices',
    },
    {
      icon: 'shield-checkmark-outline',
      label: 'Seguridad',
      description: isManager
        ? 'Verificación en dos pasos, contraseña y PIN'
        : 'Verificación en dos pasos y contraseña',
      href: '/settings/security',
    },
    {
      icon: 'notifications-outline',
      label: 'Notificaciones',
      description: 'Qué avisos quieres recibir',
      href: '/settings/notifications',
    },
  ];

  const list = (items: Row[], locked = false) => (
    <Card style={{ padding: 0 }}>
      {items.map((r, i) => (
        <Pressable
          key={r.label}
          accessibilityRole="button"
          accessibilityHint={locked ? 'Pide el PIN de administración' : undefined}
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
          <Ionicons
            name={locked ? 'lock-closed-outline' : 'chevron-forward'}
            size={18}
            color={t.colors.textMuted}
          />
        </Pressable>
      ))}
    </Card>
  );

  function confirmSignOut() {
    Alert.alert('Cerrar sesión', '¿Seguro que quieres salir?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Ajustes' }} />
      {isManager ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="lock-closed" size={16} color={t.colors.accentText} />
            <Text variant="h3">Panel de administración</Text>
          </View>
          <Text variant="small" muted>
            Solo para el dueño y los administradores. Se abre con tu PIN de 6 números.
          </Text>
          {list(adminRows, true)}
        </View>
      ) : null}
      {list(rows)}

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
