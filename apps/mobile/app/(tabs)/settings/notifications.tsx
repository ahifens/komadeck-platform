import { useState } from 'react';
import { Stack } from 'expo-router';
import { Card, FormError, Screen, SwitchRow, Text } from '@/components/ui';
import { useUpdateBusiness } from '@/api/business';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';

export default function NotificationsScreen() {
  const { business } = useAuth();
  const update = useUpdateBusiness();
  const [settings, setSettings] = useState(business!.notification_settings);
  const [error, setError] = useState<string | null>(null);

  function toggle(key: keyof typeof settings, value: boolean) {
    const next = { ...settings, [key]: value };
    setSettings(next);
    update.mutate(
      { notification_settings: next },
      {
        onError: (e) => {
          setSettings(settings);
          setError(friendlyError(e));
        },
      },
    );
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Notificaciones' }} />
      <Text muted>Elige qué avisos quieres recibir en este móvil.</Text>
      <Card style={{ gap: 8 }}>
        <SwitchRow
          label="Mensajes nuevos"
          description="Chat y correos de tus clientes."
          value={settings.messages}
          onChange={(v) => toggle('messages', v)}
        />
        <SwitchRow
          label="Clientes nuevos"
          description="Cuando alguien te contacta por primera vez."
          value={settings.new_clients}
          onChange={(v) => toggle('new_clients', v)}
        />
        <SwitchRow
          label="Publicaciones en redes"
          description="Si una publicación falla o se completa."
          value={settings.social}
          onChange={(v) => toggle('social', v)}
        />
      </Card>
      <FormError message={error} />
    </Screen>
  );
}
