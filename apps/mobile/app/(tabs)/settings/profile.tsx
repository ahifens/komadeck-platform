import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Stack, router } from 'expo-router';
import { businessUpdateSchema } from '@komadeck/shared/schemas';
import { Button, Card, FormError, Screen, SwitchRow, Text, TextField } from '@/components/ui';
import { useUpdateBusiness, useUploadBrandImage } from '@/api/business';
import { zodFieldErrors, type FieldErrors } from '@/hooks/useZodForm';
import { env } from '@/lib/env';
import { friendlyError } from '@/lib/errors';
import { publicImageUrl } from '@/lib/images';
import { useAuth } from '@/providers/AuthProvider';
import { AdminGate } from '@/features/admin/AdminGate';
import { useTheme } from '@/theme';

function ProfileScreenContent() {
  const t = useTheme();
  const { business } = useAuth();
  const b = business!;
  const update = useUpdateBusiness();
  const upload = useUploadBrandImage();
  const [form, setForm] = useState({
    name: b.name,
    slug: b.slug,
    sector: b.sector ?? '',
    city: b.city ?? '',
    tagline: b.tagline ?? '',
    description: b.description ?? '',
    contact_email: b.contact_email ?? '',
    phone: b.phone ?? '',
    website: b.website ?? '',
    published: b.published,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function pick(kind: 'logo' | 'cover') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Necesitamos permiso',
        'Permite el acceso a tus fotos en los ajustes del móvil.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Abrir ajustes', onPress: () => Linking.openSettings() },
        ],
      );
      return;
    }
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: kind === 'logo' ? [1, 1] : [12, 5],
      quality: 1,
    });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    upload.mutate(
      { kind, uri: a.uri, width: a.width, height: a.height },
      { onError: (e) => setFormError(friendlyError(e)) },
    );
  }

  async function onSave() {
    setFormError(null);
    const parsed = businessUpdateSchema.safeParse(form);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    if (form.slug !== b.slug) {
      const ok = await new Promise<boolean>((resolve) =>
        Alert.alert(
          '¿Cambiar la dirección?',
          'Los enlaces antiguos a tu página dejarán de funcionar.',
          [
            { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Cambiar', onPress: () => resolve(true) },
          ],
        ),
      );
      if (!ok) return;
    }
    const d = parsed.data;
    try {
      await update.mutateAsync({
        name: d.name,
        slug: d.slug,
        sector: d.sector,
        city: d.city,
        tagline: d.tagline || null,
        description: d.description || null,
        contact_email: d.contact_email,
        phone: d.phone ?? null,
        website: d.website ?? null,
        published: d.published,
      });
      router.back();
    } catch (e) {
      setFormError(friendlyError(e));
    }
  }

  const logo = publicImageUrl(b.logo_url, 'logos');
  const cover = publicImageUrl(b.cover_url, 'logos');
  const webHost = env.webUrl.replace(/^https?:\/\//, '');

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Perfil del negocio' }} />

      <Card style={{ gap: 12 }}>
        <Text variant="h3">Imagen</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cambiar portada"
          onPress={() => pick('cover')}
        >
          <View
            style={{
              aspectRatio: 12 / 5,
              borderRadius: 14,
              overflow: 'hidden',
              backgroundColor: t.colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {cover ? (
              <Image source={cover} style={{ position: 'absolute', inset: 0 }} contentFit="cover" />
            ) : null}
            <Text
              variant="label"
              style={{
                backgroundColor: t.colors.surface,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
              }}
            >
              {cover ? 'Cambiar portada' : 'Añadir portada'}
            </Text>
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              overflow: 'hidden',
              backgroundColor: t.colors.border,
            }}
          >
            {logo ? (
              <Image
                source={logo}
                style={{ flex: 1 }}
                contentFit="cover"
                accessibilityLabel="Logo actual"
              />
            ) : null}
          </View>
          <Button
            title={logo ? 'Cambiar logo' : 'Añadir logo'}
            onPress={() => pick('logo')}
            loading={upload.isPending}
          />
        </View>
      </Card>

      <TextField
        label="Nombre del negocio"
        value={form.name}
        onChangeText={(v) => set('name', v)}
        error={errors.name}
      />
      <TextField
        label="Dirección de tu página"
        prefix={`${webHost}/`}
        value={form.slug}
        onChangeText={(v) => set('slug', v.toLowerCase())}
        error={errors.slug}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <TextField
        label="Sector"
        value={form.sector}
        onChangeText={(v) => set('sector', v)}
        error={errors.sector}
      />
      <TextField
        label="Ciudad"
        value={form.city}
        onChangeText={(v) => set('city', v)}
        error={errors.city}
      />
      <TextField
        label="Frase corta"
        value={form.tagline}
        onChangeText={(v) => set('tagline', v)}
        error={errors.tagline}
        maxLength={140}
      />
      <TextField
        label="Descripción"
        value={form.description}
        onChangeText={(v) => set('description', v)}
        error={errors.description}
        multiline
        maxLength={2000}
      />
      <TextField
        label="Email de contacto"
        value={form.contact_email}
        onChangeText={(v) => set('contact_email', v)}
        error={errors.contact_email}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <TextField
        label="Teléfono"
        value={form.phone}
        onChangeText={(v) => set('phone', v)}
        error={errors.phone}
        keyboardType="phone-pad"
      />
      <TextField
        label="Web"
        value={form.website}
        onChangeText={(v) => set('website', v)}
        error={errors.website}
        autoCapitalize="none"
        keyboardType="url"
        placeholder="https://"
      />

      <Card>
        <SwitchRow
          label="Página pública visible"
          description={
            form.published
              ? 'Tu página aparece en el directorio.'
              : 'Tu página está oculta para el público.'
          }
          value={form.published}
          onChange={(v) => set('published', v)}
        />
      </Card>

      <FormError message={formError} />
      <Button
        title="Guardar cambios"
        variant="primary"
        onPress={onSave}
        loading={update.isPending}
      />
    </Screen>
  );
}

/** Panel de administración: hace falta el PIN (dueño y administradores). */
export default function ProfileScreen() {
  return (
    <AdminGate title="Perfil del negocio">
      <ProfileScreenContent />
    </AdminGate>
  );
}
