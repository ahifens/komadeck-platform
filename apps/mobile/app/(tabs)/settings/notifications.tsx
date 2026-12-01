import { useState } from 'react';
import { Stack } from 'expo-router';
import { Button, Card, FormError, Screen, SwitchRow, Text } from '@/components/ui';
import { registerForPush, type PushStatus } from '@/lib/push';
import { useUpdateBusiness } from '@/api/business';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';

export default function NotificationsScreen() {
  const { business } = useAuth();
  const update = useUpdateBusiness();
  const [settings, setSettings] = useState(business!.notification_settings);
  const [error, setError] = useState<string | null>(null);
  const [push, setPush] = useState<PushStatus | null>(null);
  const [checking, setChecking] = useState(false);

  async function activate() {
    setChecking(true);
    setPush(await registerForPush({ ask: true }));
    setChecking(false);
  }

  const pushText: Record<PushStatus, string> = {
    granted: '✓ Este móvil recibirá los avisos.',
    denied: 'Has bloqueado las notificaciones. Actívalas en los ajustes del móvil para KomaDeck.',
    unsupported: 'Las notificaciones push necesitan un móvil real (no funcionan en el simulador).',
    'no-project': 'Falta EAS_PROJECT_ID en apps/mobile/.env (mira el README, sección Expo).',
    error:
      'No se pudo activar. En Android, las push no funcionan en Expo Go: usa una versión de desarrollo.',
  };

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
      <Card style={{ gap: 10 }}>
        <Text variant="h3">Este móvil</Text>
        {push ? (
          <Text variant="small" muted={push !== 'granted'}>
            {pushText[push]}
          </Text>
        ) : null}
        <Button
          title="Activar notificaciones"
          variant="primary"
          onPress={activate}
          loading={checking}
        />
      </Card>
      <Text muted>Elige qué avisos quieres recibir.</Text>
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
