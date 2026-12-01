import { Alert } from 'react-native';
import { Button, Card, Screen, Text } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { socialNetworkLabels } from '@komadeck/shared/types';

export default function SettingsScreen() {
  const { business, session, signOut } = useAuth();
  if (!business) return null;

  function confirmSignOut() {
    Alert.alert('Cerrar sesión', '¿Seguro que quieres salir?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  return (
    <Screen edges={['top']}>
      <Text variant="h1">Ajustes</Text>

      <Card style={{ gap: 6 }}>
        <Text variant="h3">Perfil del negocio</Text>
        <Text>{business.name}</Text>
        <Text muted>/{business.slug}</Text>
        <Text muted>{business.contact_email}</Text>
      </Card>

      <Card style={{ gap: 6 }}>
        <Text variant="h3">Redes</Text>
        <Text muted>
          {business.connected_networks.length
            ? business.connected_networks.map((n) => socialNetworkLabels[n]).join(', ')
            : 'No publicas en ninguna red todavía.'}
        </Text>
      </Card>

      <Card style={{ gap: 6 }}>
        <Text variant="h3">Cuenta</Text>
        <Text muted>{session?.user.email}</Text>
      </Card>

      <Button title="Cerrar sesión" variant="danger" onPress={confirmSignOut} />
    </Screen>
  );
}
