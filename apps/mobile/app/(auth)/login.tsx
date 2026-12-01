import { useState } from 'react';
import { View } from 'react-native';
import { Link } from 'expo-router';
import { signInSchema } from '@komadeck/shared/schemas';
import { Button, Logo, Screen, Text, TextField } from '@/components/ui';
import { useZodForm } from '@/hooks/useZodForm';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { useTheme } from '@/theme';

export default function LoginScreen() {
  const t = useTheme();
  const { values, setValue, errors, validate } = useZodForm(signInSchema, {
    email: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function onSubmit() {
    setFormError(null);
    const data = validate();
    if (!data) return;
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword(data);
    setLoading(false);
    if (error) setFormError(friendlyError(error));
    // Si va bien, el layout raíz redirige solo (Stack.Protected).
  }

  return (
    <Screen style={{ justifyContent: 'center' }}>
      <View style={{ alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <Logo size={56} />
        <Text muted style={{ textAlign: 'center' }}>
          Tus trabajos, tus clientes y tus mensajes en un solo sitio.
        </Text>
      </View>

      <Text variant="h2">Inicia sesión</Text>

      <TextField
        label="Email"
        value={values.email}
        onChangeText={(v) => setValue('email', v)}
        error={errors.email}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder="tu@negocio.es"
      />
      <TextField
        label="Contraseña"
        value={values.password}
        onChangeText={(v) => setValue('password', v)}
        error={errors.password}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={onSubmit}
      />

      {formError ? (
        <Text color={t.colors.danger} accessibilityRole="alert">
          {formError}
        </Text>
      ) : null}

      <Button title="Entrar" variant="primary" onPress={onSubmit} loading={loading} />

      <Link href="/forgot-password" asChild>
        <Button title="¿Has olvidado tu contraseña?" variant="ghost" />
      </Link>

      <View
        style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 }}
      >
        <Text muted>¿Aún no tienes cuenta?</Text>
        <Link href="/register" asChild>
          <Button title="Regístrate" variant="ghost" />
        </Link>
      </View>
    </Screen>
  );
}
