import { useState } from 'react';
import { Linking } from 'react-native';
import * as ExpoLinking from 'expo-linking';
import { signUpSchema } from '@komadeck/shared/schemas';
import { Button, Card, Checkbox, Screen, Text, TextField } from '@/components/ui';
import { useZodForm } from '@/hooks/useZodForm';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { PASSWORD_HINT, PWNED_MESSAGE, isPasswordPwned } from '@/lib/pwned';
import { env } from '@/lib/env';
import { useTheme } from '@/theme';

export default function RegisterScreen() {
  const t = useTheme();
  const form = useZodForm(signUpSchema, {
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    acceptTerms: false as unknown as true,
  });
  const { values, setValue, errors, validate } = form;
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<string | null>(null);

  async function onSubmit() {
    setFormError(null);
    const data = validate();
    if (!data) return;
    setLoading(true);
    if (await isPasswordPwned(data.password)) {
      setLoading(false);
      return setFormError(PWNED_MESSAGE);
    }
    const { data: res, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: { full_name: data.fullName },
        emailRedirectTo: ExpoLinking.createURL('/login'),
      },
    });
    setLoading(false);
    if (error) return setFormError(friendlyError(error));
    // Con confirmación de email activada no hay sesión todavía.
    if (!res.session) setPendingConfirmation(data.email);
  }

  if (pendingConfirmation) {
    return (
      <Screen style={{ justifyContent: 'center' }}>
        <Card style={{ gap: 12 }}>
          <Text variant="h2">Revisa tu correo</Text>
          <Text>
            Te hemos enviado un enlace a <Text variant="bodyStrong">{pendingConfirmation}</Text>{' '}
            para confirmar tu cuenta. Después, vuelve aquí e inicia sesión.
          </Text>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Text variant="h2">Crea tu cuenta</Text>
      <Text muted>En dos minutos tendrás tu página pública lista para enseñar tus trabajos.</Text>

      <TextField
        label="Tu nombre"
        value={values.fullName}
        onChangeText={(v) => setValue('fullName', v)}
        error={errors.fullName}
        autoComplete="name"
        textContentType="name"
      />
      <TextField
        label="Email"
        value={values.email}
        onChangeText={(v) => setValue('email', v)}
        error={errors.email}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <TextField
        label="Contraseña"
        value={values.password}
        onChangeText={(v) => setValue('password', v)}
        error={errors.password}
        hint={PASSWORD_HINT}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <TextField
        label="Repite la contraseña"
        value={values.confirmPassword}
        onChangeText={(v) => setValue('confirmPassword', v)}
        error={errors.confirmPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <Checkbox
        checked={values.acceptTerms === true}
        onChange={(v) => setValue('acceptTerms', v as true)}
        error={errors.acceptTerms}
        label={
          <Text variant="small">
            He leído y acepto la{' '}
            <Text
              variant="small"
              color={t.colors.accentText}
              accessibilityRole="link"
              onPress={() => Linking.openURL(`${env.webUrl}/privacidad`)}
              style={{ textDecorationLine: 'underline' }}
            >
              política de privacidad
            </Text>
            .
          </Text>
        }
      />

      {formError ? (
        <Text color={t.colors.danger} accessibilityRole="alert">
          {formError}
        </Text>
      ) : null}

      <Button title="Crear cuenta" variant="primary" onPress={onSubmit} loading={loading} />
    </Screen>
  );
}
