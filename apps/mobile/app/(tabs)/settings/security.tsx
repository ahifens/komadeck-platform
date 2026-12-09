import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import type { Factor } from '@supabase/supabase-js';
import { Button, Card, ErrorState, FormError, LoadingState, Screen, Text } from '@/components/ui';
import { MfaEnroll } from '@/features/mfa/MfaEnroll';
import { CreatePin } from '@/features/admin/AdminGate';
import { useAuth } from '@/providers/AuthProvider';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { useTheme } from '@/theme';

/** Ajustes → Seguridad: dispositivos de verificación en dos pasos y consejos de contraseña. */
export default function SecurityScreen() {
  const t = useTheme();
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { isManager } = useAuth();
  const [pinSaved, setPinSaved] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    const { data, error: e } = await supabase.auth.mfa.listFactors();
    if (e) return setLoadError(friendlyError(e));
    setFactors(data.totp);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  function remove(f: Factor) {
    Alert.alert(
      'Quitar dispositivo',
      `Ya no podrás entrar con los códigos de «${f.friendly_name ?? 'este dispositivo'}».`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Quitar',
          style: 'destructive',
          onPress: async () => {
            const { error: e } = await supabase.auth.mfa.unenroll({ factorId: f.id });
            if (e) return setError(friendlyError(e));
            await load();
          },
        },
      ],
    );
  }

  if (loadError) return <ErrorState message={loadError} onRetry={load} />;
  if (!factors) return <LoadingState label="Cargando seguridad…" />;

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Seguridad' }} />
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="shield-checkmark" size={22} color={t.colors.success} />
          <Text variant="h3">Verificación en dos pasos activada</Text>
        </View>
        <Text muted>
          Es obligatoria para todo el equipo. Añade un segundo dispositivo (otro móvil o un gestor
          de contraseñas) por si pierdes el primero.
        </Text>
      </Card>

      <Text variant="h3">Tus dispositivos</Text>
      {factors.map((f) => (
        <Card key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name="phone-portrait-outline" size={22} color={t.colors.text} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{f.friendly_name ?? 'App de códigos'}</Text>
            <Text variant="small" muted>
              Activado el {new Date(f.created_at).toLocaleDateString('es-ES')}
            </Text>
          </View>
          {factors.length > 1 ? (
            <Button title="Quitar" variant="ghost" onPress={() => remove(f)} />
          ) : null}
        </Card>
      ))}
      {factors.length === 1 ? (
        <Text variant="small" muted>
          No puedes quitar tu único dispositivo: la verificación en dos pasos es obligatoria.
        </Text>
      ) : null}
      <FormError message={error} />

      {adding ? (
        <MfaEnroll
          friendlyName="Otro dispositivo"
          onDone={async () => {
            setAdding(false);
            await load();
          }}
        />
      ) : (
        <Button title="Añadir otro dispositivo" onPress={() => setAdding(true)} />
      )}

      {isManager ? (
        <Card style={{ gap: 10 }}>
          <Text variant="h3">PIN del panel de administración</Text>
          <Text muted>
            6 números que te pedimos para entrar al panel de administración. Sin repeticiones ni
            secuencias (nada de 111111 o 123456). Tras 5 intentos fallidos se bloquea 15 minutos.
          </Text>
          {pinSaved ? (
            <Text color={t.colors.success}>PIN cambiado.</Text>
          ) : (
            <CreatePin current onDone={() => setPinSaved(true)} />
          )}
        </Card>
      ) : null}

      <Card style={{ gap: 6 }}>
        <Text variant="h3">Tu contraseña</Text>
        <Text muted>
          Usa una contraseña larga (12 caracteres o más) y única: que no uses en ninguna otra web.
          Al crearla comprobamos que no tenga tu nombre ni tu email y que no aparezca en
          filtraciones conocidas. Para cambiarla, cierra sesión y usa «¿Has olvidado tu
          contraseña?».
        </Text>
      </Card>
    </Screen>
  );
}
