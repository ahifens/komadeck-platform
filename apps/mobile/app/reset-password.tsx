import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { z } from 'zod';
import { passwordSchema } from '@komadeck/shared/schemas';
import { Button, ErrorState, LoadingState, Screen, Text, TextField } from '@/components/ui';
import { useZodForm } from '@/hooks/useZodForm';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { PASSWORD_HINT, PWNED_MESSAGE, isPasswordPwned } from '@/lib/pwned';
import { passwordProblems } from '@komadeck/shared/schemas';
import { useTheme } from '@/theme';

const schema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  });

/** Abierta desde el enlace del email (komadeck://reset-password?code=…). */
export default function ResetPasswordScreen() {
  const t = useTheme();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [status, setStatus] = useState<'exchanging' | 'ready' | 'error'>('exchanging');
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { values, setValue, errors, validate } = useZodForm(schema, {
    password: '',
    confirmPassword: '',
  });

  useEffect(() => {
    if (!code) {
      setStatus('error');
      return;
    }
    supabase.auth
      .exchangeCodeForSession(code)
      .then(({ error }) => setStatus(error ? 'error' : 'ready'));
  }, [code]);

  async function onSubmit() {
    const data = validate();
    if (!data) return;
    setFormError(null);
    setLoading(true);
    const { data: u } = await supabase.auth.getUser();
    const personal = passwordProblems(data.password, {
      email: u.user?.email,
      name: u.user?.user_metadata?.full_name as string | undefined,
    }).find((m) => m.includes('nombre'));
    if (personal || (await isPasswordPwned(data.password))) {
      setLoading(false);
      return setFormError(personal ?? PWNED_MESSAGE);
    }
    const { error } = await supabase.auth.updateUser({ password: data.password });
    setLoading(false);
    if (error) return setFormError(friendlyError(error));
    router.replace('/');
  }

  if (status === 'exchanging') return <LoadingState label="Comprobando el enlace…" />;
  if (status === 'error')
    return (
      <Screen scroll={false}>
        <ErrorState message="El enlace no es válido o ha caducado. Pide uno nuevo desde «¿Has olvidado tu contraseña?»." />
      </Screen>
    );

  return (
    <Screen>
      <Text variant="h2">Nueva contraseña</Text>
      <TextField
        label="Contraseña nueva"
        hint={PASSWORD_HINT}
        value={values.password}
        onChangeText={(v) => setValue('password', v)}
        error={errors.password}
        secureTextEntry
        autoComplete="new-password"
      />
      <TextField
        label="Repite la contraseña"
        value={values.confirmPassword}
        onChangeText={(v) => setValue('confirmPassword', v)}
        error={errors.confirmPassword}
        secureTextEntry
      />
      {formError ? <Text color={t.colors.danger}>{formError}</Text> : null}
      <Button title="Guardar contraseña" variant="primary" onPress={onSubmit} loading={loading} />
    </Screen>
  );
}
