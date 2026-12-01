import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { clientSchema } from '@komadeck/shared/schemas';
import { Button, FormError, Screen, TextField } from '@/components/ui';
import { useCreateClient } from '@/api/clients';
import { useZodForm } from '@/hooks/useZodForm';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';

export default function NewClientScreen() {
  const { business } = useAuth();
  const create = useCreateClient(business!.id);
  const { values, setValue, errors, validate } = useZodForm(clientSchema, {
    name: '',
    email: '',
    phone: '',
    notes: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  async function onSave() {
    const data = validate();
    if (!data) return;
    try {
      const c = await create.mutateAsync(data);
      router.replace(`/clients/${c.id}`);
    } catch (e) {
      setFormError(friendlyError(e));
    }
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Nuevo cliente' }} />
      <TextField
        label="Nombre"
        value={values.name}
        onChangeText={(v) => setValue('name', v)}
        error={errors.name}
        autoComplete="name"
      />
      <TextField
        label="Email (opcional)"
        value={values.email}
        onChangeText={(v) => setValue('email', v)}
        error={errors.email}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <TextField
        label="Teléfono (opcional)"
        value={values.phone}
        onChangeText={(v) => setValue('phone', v)}
        error={errors.phone}
        keyboardType="phone-pad"
      />
      <TextField
        label="Notas (opcional)"
        value={values.notes}
        onChangeText={(v) => setValue('notes', v)}
        multiline
      />
      <FormError message={formError} />
      <Button
        title="Guardar cliente"
        variant="primary"
        onPress={onSave}
        loading={create.isPending}
      />
    </Screen>
  );
}
