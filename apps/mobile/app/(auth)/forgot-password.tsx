import { useState } from 'react';
import * as ExpoLinking from 'expo-linking';
import { resetPasswordSchema } from '@komadeck/shared/schemas';
import { Button, Card, Screen, Text, TextField } from '@/components/ui';
import { useZodForm } from '@/hooks/useZodForm';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { useTheme } from '@/theme';

export default function ForgotPasswordScreen() {
  const t = useTheme();
  const { values, setValue, errors, validate } = useZodForm(resetPasswordSchema, { email: '' });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function onSubmit() {
    setFormError(null);
    const data = validate();
    if (!data) return;
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(data.email, {
      redirectTo: ExpoLinking.createURL('/reset-password'),
    });
    setLoading(false);
    if (error) return setFormError(friendlyError(error));
    setSent(true);
  }

  if (sent) {
    return (
      <Screen>
        <Card style={{ gap: 8 }}>
          <Text variant="h3">Revisa tu correo</Text>
          <Text>
            Si existe una cuenta con ese email, recibirás un enlace para crear una contraseña nueva.
          </Text>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Text variant="h2">Recupera tu contraseña</Text>
      <Text muted>Te enviaremos un enlace para crear una nueva.</Text>
      <TextField
        label="Email"
        value={values.email}
        onChangeText={(v) => setValue('email', v)}
        error={errors.email}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      {formError ? <Text color={t.colors.danger}>{formError}</Text> : null}
      <Button title="Enviar enlace" variant="primary" onPress={onSubmit} loading={loading} />
    </Screen>
  );
}
