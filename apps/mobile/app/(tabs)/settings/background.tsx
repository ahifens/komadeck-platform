import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { businessBackgroundSchema } from '@komadeck/shared/schemas';
import { backgroundColor, backgroundPresets, type BackgroundPreset } from '@komadeck/shared/types';
import { Button, Card, FormError, Screen, Text } from '@/components/ui';
import { useRemoveBackgroundImage, useUpdateBusiness, useUploadBrandImage } from '@/api/business';
import { friendlyError } from '@/lib/errors';
import { publicImageUrl } from '@/lib/images';
import { useAuth } from '@/providers/AuthProvider';
import { AdminGate } from '@/features/admin/AdminGate';
import { useTheme } from '@/theme';

// Colores de la vista previa: siempre los del tema claro, como en la web pública.
const INK = '#140E2E';
const INK_MUTED = '#646075';

function BackgroundScreenContent() {
  const t = useTheme();
  const { business } = useAuth();
  const b = business!;
  const update = useUpdateBusiness();
  const upload = useUploadBrandImage();
  const remove = useRemoveBackgroundImage();
  const [preset, setPreset] = useState<BackgroundPreset>(b.background_preset ?? 'claro');
  const [error, setError] = useState<string | null>(null);
  const image = publicImageUrl(b.background_url, 'logos');
  const dirty = preset !== (b.background_preset ?? 'claro');

  async function pickImage() {
    setError(null);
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
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    upload.mutate(
      { kind: 'background', uri: a.uri, width: a.width, height: a.height },
      {
        onSuccess: () => setPreset('imagen'),
        onError: (e) => setError(friendlyError(e)),
      },
    );
  }

  function confirmRemove() {
    Alert.alert('Quitar imagen', 'Tu página volverá al fondo claro.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar',
        style: 'destructive',
        onPress: () =>
          remove.mutate(undefined, {
            onSuccess: () => setPreset('claro'),
            onError: (e) => setError(friendlyError(e)),
          }),
      },
    ]);
  }

  async function onSave() {
    setError(null);
    const parsed = businessBackgroundSchema.safeParse({
      background_preset: preset,
      background_url: b.background_url,
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Revisa el fondo');
    try {
      await update.mutateAsync({ background_preset: parsed.data.background_preset });
      router.back();
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  const swatch = (selected: boolean) => ({
    width: 64,
    height: 64,
    borderRadius: 16,
    borderWidth: selected ? 3 : 1,
    borderColor: selected ? t.colors.accentText : t.colors.border,
    overflow: 'hidden' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  });

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Fondo de tu página' }} />

      <Card style={{ gap: 8 }}>
        <Text variant="h3">Vista previa</Text>
        <View
          accessibilityLabel="Vista previa del fondo"
          style={{
            height: 150,
            borderRadius: 14,
            overflow: 'hidden',
            backgroundColor: backgroundColor(preset),
            padding: 16,
            justifyContent: 'flex-end',
            borderWidth: 1,
            borderColor: t.colors.border,
          }}
        >
          {preset === 'imagen' && image ? (
            <>
              <Image source={image} style={{ position: 'absolute', inset: 0 }} contentFit="cover" />
              {/* Capa clara para que el texto se lea sobre cualquier imagen. */}
              <View
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundColor: 'rgba(248,249,250,0.88)',
                }}
              />
            </>
          ) : null}
          <Text variant="h3" color={INK}>
            {b.name}
          </Text>
          <Text variant="small" color={INK_MUTED}>
            {[b.sector, b.city].filter(Boolean).join(' · ') || 'Así se verá tu página'}
          </Text>
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <Text variant="h3">Colores</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {backgroundPresets.map((p) => {
            const selected = preset === p.id;
            return (
              <Pressable
                key={p.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`Fondo ${p.label}`}
                onPress={() => setPreset(p.id)}
                style={{ alignItems: 'center', gap: 4 }}
              >
                <View style={[swatch(selected), { backgroundColor: p.color }]}>
                  {selected ? <Ionicons name="checkmark" size={22} color={INK} /> : null}
                </View>
                <Text variant="small">{p.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <Text variant="h3">Imagen propia</Text>
        <Text variant="small" muted>
          Usa una ilustración, una textura o una foto de tu taller. Le pondremos una capa clara
          encima para que los textos se lean bien.
        </Text>
        {image ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected: preset === 'imagen' }}
              accessibilityLabel="Fondo con tu imagen"
              onPress={() => setPreset('imagen')}
              style={swatch(preset === 'imagen')}
            >
              <Image source={image} style={{ position: 'absolute', inset: 0 }} contentFit="cover" />
              {preset === 'imagen' ? (
                <Ionicons name="checkmark-circle" size={24} color={INK} />
              ) : null}
            </Pressable>
            <View style={{ flex: 1, gap: 8 }}>
              <Button title="Cambiar imagen" onPress={pickImage} loading={upload.isPending} />
              <Button
                title="Quitar imagen"
                variant="ghost"
                onPress={confirmRemove}
                loading={remove.isPending}
              />
            </View>
          </View>
        ) : (
          <Button title="Subir imagen" onPress={pickImage} loading={upload.isPending} />
        )}
      </Card>

      <FormError message={error} />
      <Button
        title="Guardar fondo"
        variant="primary"
        onPress={onSave}
        disabled={!dirty}
        loading={update.isPending}
      />
    </Screen>
  );
}

/** Panel de administración: hace falta el PIN (dueño y administradores). */
export default function BackgroundScreen() {
  return (
    <AdminGate title="Fondo de tu página">
      <BackgroundScreenContent />
    </AdminGate>
  );
}
