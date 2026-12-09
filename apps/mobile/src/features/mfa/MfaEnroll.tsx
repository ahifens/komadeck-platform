import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  Button,
  Card,
  ErrorState,
  FormError,
  LoadingState,
  Text,
  TextField,
} from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { cleanCode, groupSecret, svgFromDataUri } from './logic';

type Enrollment = { factorId: string; qr: string; secret: string; uri: string };

/**
 * Activa un dispositivo de verificación en dos pasos (app de códigos: Google Authenticator,
 * Microsoft Authenticator, 1Password…). Se usa en el alta obligatoria y en Ajustes → Seguridad.
 */
export function MfaEnroll({
  friendlyName,
  onDone,
}: {
  friendlyName: string;
  onDone: () => void | Promise<void>;
}) {
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const start = useCallback(async () => {
    setLoadError(null);
    // Quita intentos anteriores sin terminar para no acumular dispositivos a medias.
    const { data: factors } = await supabase.auth.mfa.listFactors();
    for (const f of factors?.all ?? []) {
      if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error: e } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `${friendlyName} · ${new Date().toISOString().slice(0, 16)}`,
      issuer: 'KomaDeck',
    });
    if (e || !data) return setLoadError(friendlyError(e));
    setEnrollment({
      factorId: data.id,
      qr: data.totp.qr_code,
      secret: data.totp.secret,
      uri: data.totp.uri,
    });
  }, [friendlyName]);

  useEffect(() => {
    void start();
  }, [start]);

  async function verify() {
    if (!enrollment) return;
    const c = cleanCode(code);
    if (c.length !== 6) return setError('Escribe los 6 números que te muestra la app');
    setError(null);
    setVerifying(true);
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({
      factorId: enrollment.factorId,
      code: c,
    });
    setVerifying(false);
    if (e) return setError('El código no es correcto o ha caducado. Prueba con el siguiente.');
    await onDone();
  }

  if (loadError) return <ErrorState message={loadError} onRetry={start} />;
  if (!enrollment) return <LoadingState label="Preparando la verificación…" />;

  return (
    <View style={{ gap: 16 }}>
      <Card style={{ gap: 12 }}>
        <Text variant="h3">1. Añade KomaDeck a tu app de códigos</Text>
        <Text muted>
          Usa Google Authenticator, Microsoft Authenticator, 1Password o similar. Desde otro móvil,
          escanea el código; en este mismo móvil, toca «Abrir en la app de códigos» o copia la
          clave.
        </Text>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel="Código QR para la app de códigos"
          style={{ alignSelf: 'center', backgroundColor: '#FFFFFF', padding: 12, borderRadius: 16 }}
        >
          <SvgXml xml={svgFromDataUri(enrollment.qr)} width={180} height={180} />
        </View>
        <Button
          title="Abrir en la app de códigos"
          onPress={() => void Linking.openURL(enrollment.uri).catch(() => {})}
        />
        <Text variant="small" muted>
          Clave para escribirla a mano:
        </Text>
        <Text variant="bodyStrong" selectable accessibilityLabel={`Clave ${enrollment.secret}`}>
          {groupSecret(enrollment.secret)}
        </Text>
      </Card>
      <Card style={{ gap: 12 }}>
        <Text variant="h3">2. Escribe el código de 6 números</Text>
        <TextField
          label="Código"
          value={code}
          onChangeText={(v) => setCode(cleanCode(v))}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          placeholder="123456"
        />
        <FormError message={error} />
        <Button title="Activar" variant="primary" onPress={verify} loading={verifying} />
      </Card>
    </View>
  );
}
