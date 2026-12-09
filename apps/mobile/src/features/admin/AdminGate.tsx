import { useEffect, useState, type ReactNode } from 'react';
import { Alert, AppState, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { adminPinProblem } from '@komadeck/shared/schemas';
import {
  Button,
  Card,
  ErrorState,
  FormError,
  LoadingState,
  Screen,
  Text,
  TextField,
} from '@/components/ui';
import { useAdminStatus, useLockAdmin, useSetAdminPin, useUnlockAdmin } from '@/api/admin';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';
import { clock, isUnlocked, minutesLeft, onlyDigits } from './logic';

function PinField({
  label,
  value,
  onChange,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <TextField
      label={label}
      value={value}
      onChangeText={(v) => onChange(onlyDigits(v))}
      keyboardType="number-pad"
      secureTextEntry
      maxLength={6}
      autoFocus={autoFocus}
      autoComplete="off"
      textContentType="none"
      placeholder="••••••"
    />
  );
}

/** Crear un PIN nuevo (primera vez o tras olvidarlo). */
export function CreatePin({ current, onDone }: { current?: boolean; onDone?: () => void }) {
  const setPin = useSetAdminPin();
  const [old, setOld] = useState('');
  const [pin, setPinValue] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const problem = adminPinProblem(pin);
    if (problem) return setError(problem);
    if (pin !== repeat) return setError('Los dos PIN no coinciden');
    if (current && old.length !== 6) return setError('Escribe tu PIN actual');
    setError(null);
    try {
      const r = await setPin.mutateAsync({ pin, current: current ? old : undefined });
      if (!r.ok) return setError(r.message);
      setOld('');
      setPinValue('');
      setRepeat('');
      onDone?.();
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  return (
    <View style={{ gap: 12 }}>
      {current ? <PinField label="PIN actual" value={old} onChange={setOld} /> : null}
      <PinField
        label="PIN nuevo (6 números)"
        value={pin}
        onChange={setPinValue}
        autoFocus={!current}
      />
      <PinField label="Repite el PIN" value={repeat} onChange={setRepeat} />
      <FormError message={error} />
      <Button title="Guardar PIN" variant="primary" onPress={save} loading={setPin.isPending} />
    </View>
  );
}

/**
 * Protege el panel de administración: hasta escribir el PIN de 6 números no se ve el
 * contenido. La base de datos también lo exige, así que no basta con saltarse esta pantalla.
 */
export function AdminGate({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  const { isManager, signOut } = useAuth();
  const status = useAdminStatus(isManager);
  const unlock = useUnlockAdmin();
  const lock = useLockAdmin();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [now, setNow] = useState(Date.now());

  // Reloj para el aviso de minutos y el bloqueo automático al caducar.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  // Al salir de la app el panel se bloquea.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') lock.mutate();
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!isManager) return <>{children}</>;
  if (status.isPending) return <LoadingState label="Comprobando el panel…" />;
  if (status.isError)
    return (
      <Screen scroll={false}>
        <ErrorState message={friendlyError(status.error)} onRetry={() => status.refetch()} />
      </Screen>
    );

  const s = status.data;
  if (isUnlocked(s.unlockedUntil, now)) {
    const mins = minutesLeft(s.unlockedUntil, now);
    return (
      <>
        <View
          accessibilityRole="summary"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 20,
            paddingVertical: 8,
            backgroundColor: t.colors.surface,
            borderBottomWidth: 1,
            borderColor: t.colors.border,
          }}
        >
          <Ionicons name="lock-open-outline" size={18} color={t.colors.success} />
          <Text variant="small" style={{ flex: 1 }}>
            Panel desbloqueado · se bloquea en {mins} min
          </Text>
          <Button title="Bloquear" variant="ghost" onPress={() => lock.mutate()} />
        </View>
        {children}
      </>
    );
  }

  async function doUnlock() {
    if (pin.length !== 6) return setError('Escribe los 6 números de tu PIN');
    setError(null);
    try {
      const r = await unlock.mutateAsync(pin);
      setPin('');
      if (!r.ok) setError(r.message);
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  function forgot() {
    if (s.canReset) return setResetting(true);
    Alert.alert(
      '¿Has olvidado el PIN?',
      'Por seguridad, cierra sesión y vuelve a entrar con tu contraseña y el código de dos pasos. Durante los 10 minutos siguientes podrás crear un PIN nuevo sin el anterior.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Cerrar sesión', style: 'destructive', onPress: () => void signOut() },
      ],
    );
  }

  const creating = !s.hasPin || resetting;
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title }} />
      <View style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
        <Ionicons name="lock-closed" size={40} color={t.colors.accentText} />
        <Text variant="h2" style={{ textAlign: 'center' }}>
          {creating ? 'Crea tu PIN de administración' : title}
        </Text>
        <Text muted style={{ textAlign: 'center' }}>
          {creating
            ? 'Protege los datos del negocio y la gestión del equipo con un PIN de 6 números. Te lo pediremos cada vez que entres al panel de administración.'
            : 'Escribe tu PIN de 6 números para entrar al panel de administración.'}
        </Text>
      </View>
      <Card style={{ gap: 12 }}>
        {creating ? (
          <CreatePin onDone={() => setResetting(false)} />
        ) : s.lockedUntil ? (
          <Text color={t.colors.danger} accessibilityRole="alert">
            Demasiados intentos. Vuelve a probar a las {clock(s.lockedUntil)}.
          </Text>
        ) : (
          <>
            <PinField label="PIN" value={pin} onChange={setPin} autoFocus />
            <FormError message={error} />
            <Button
              title="Desbloquear"
              variant="primary"
              onPress={doUnlock}
              loading={unlock.isPending}
            />
          </>
        )}
      </Card>
      {s.hasPin && !resetting ? (
        <Button title="¿Has olvidado el PIN?" variant="ghost" onPress={forgot} />
      ) : null}
    </Screen>
  );
}
