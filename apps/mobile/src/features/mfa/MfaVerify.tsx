import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, FormError, Text, TextField } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { cleanCode } from './logic';

/** Pide el código de la app de códigos para completar el inicio de sesión. */
export function MfaVerify({ onDone }: { onDone: () => void | Promise<void> }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data, error: e }) => {
      if (e) return setError(friendlyError(e));
      setFactorId(data?.totp[0]?.id ?? null);
    });
  }, []);

  async function verify() {
    const c = cleanCode(code);
    if (c.length !== 6) return setError('Escribe los 6 números que te muestra la app');
    if (!factorId)
      return setError('No encontramos tu dispositivo. Cierra sesión y vuelve a entrar.');
    setError(null);
    setLoading(true);
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: c });
    setLoading(false);
    if (e) return setError('El código no es correcto o ha caducado. Prueba con el siguiente.');
    await onDone();
  }

  return (
    <View style={{ gap: 16 }}>
      <Card style={{ gap: 12 }}>
        <Text muted>
          Abre tu app de códigos (Google Authenticator, Microsoft Authenticator…) y escribe el
          código de KomaDeck.
        </Text>
        <TextField
          label="Código de 6 números"
          value={code}
          onChangeText={(v) => setCode(cleanCode(v))}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          placeholder="123456"
          autoFocus
        />
        <FormError message={error} />
        <Button title="Entrar" variant="primary" onPress={verify} loading={loading} />
      </Card>
    </View>
  );
}
