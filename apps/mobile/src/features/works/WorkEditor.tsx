import { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { MAX_WORK_IMAGES, workSchema } from '@komadeck/shared/schemas';
import { socialNetworkLabels } from '@komadeck/shared/types';
import { Button, Card, FormError, Pill, Screen, SwitchRow, Text, TextField } from '@/components/ui';
import { useDeleteWork, useSaveWork, useWorks, type WorkWithImages } from '@/api/works';
import { useSuggestSocial } from '@/api/ai';
import { usePublishToSocial } from '@/api/social';
import { zodFieldErrors, type FieldErrors } from '@/hooks/useZodForm';
import { publicImageUrl } from '@/lib/images';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';
import { move, type DraftImage } from './logic';
import { SocialStatusList } from './SocialStatus';

let keySeq = 0;

export function WorkEditor({ existing }: { existing?: WorkWithImages }) {
  const t = useTheme();
  const { business } = useAuth();
  const businessId = business!.id;
  const networks = business!.connected_networks;
  const allWorks = useWorks(businessId);
  const save = useSaveWork();
  const remove = useDeleteWork(businessId);
  const suggest = useSuggestSocial();
  const publish = usePublishToSocial(businessId);

  const [values, setValues] = useState({
    title: existing?.title ?? '',
    description: existing?.description ?? '',
    category: existing?.category ?? '',
    published: existing?.published ?? true,
    publish_to_social: existing?.publish_to_social ?? networks.length > 0,
    social_text: existing?.social_text ?? '',
  });
  const [images, setImages] = useState<DraftImage[]>(
    existing?.images.map((i) => ({
      kind: 'existing',
      id: i.id,
      storage_path: i.storage_path,
      width: i.width,
      height: i.height,
      alt: i.alt,
    })) ?? [],
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const categories = useMemo(
    () =>
      [
        ...new Set((allWorks.data ?? []).map((w) => w.category).filter((c): c is string => !!c)),
      ].slice(0, 8),
    [allWorks.data],
  );
  const remaining = MAX_WORK_IMAGES - images.length;

  const set = <K extends keyof typeof values>(k: K, v: (typeof values)[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function addFrom(source: 'camera' | 'library') {
    if (remaining <= 0) return;
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Necesitamos permiso',
        source === 'camera'
          ? 'Para hacer fotos, permite el acceso a la cámara en los ajustes del móvil.'
          : 'Para elegir fotos, permite el acceso a tus fotos en los ajustes del móvil.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Abrir ajustes', onPress: () => Linking.openSettings() },
        ],
      );
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 1,
      exif: false,
    };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync({
            ...options,
            allowsMultipleSelection: true,
            selectionLimit: remaining,
            orderedSelection: true,
          });
    if (result.canceled) return;
    const picked: DraftImage[] = result.assets.slice(0, remaining).map((a) => ({
      kind: 'new',
      key: `n${++keySeq}`,
      localUri: a.uri,
      width: a.width,
      height: a.height,
    }));
    setImages((list) => [...list, ...picked]);
    setErrors((e) => ({ ...e, images: undefined }));
  }

  async function onSave() {
    setFormError(null);
    const parsed = workSchema.safeParse(values);
    const nextErrors: FieldErrors = parsed.success ? {} : zodFieldErrors(parsed.error);
    if (values.published && images.length === 0)
      nextErrors.images = 'Añade al menos una foto para publicarlo.';
    if (Object.keys(nextErrors).length || !parsed.success) return setErrors(nextErrors);
    try {
      await save.mutateAsync({
        businessId,
        existing,
        values: {
          ...parsed.data,
          publish_to_social: networks.length > 0 && parsed.data.publish_to_social,
        },
        images,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      router.back();
    } catch (e) {
      setFormError(friendlyError(e));
    } finally {
      setProgress(null);
    }
  }

  function onDelete() {
    if (!existing) return;
    Alert.alert(
      'Borrar trabajo',
      `«${existing.title}» desaparecerá de tu web. Esta acción no se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar',
          style: 'destructive',
          onPress: async () => {
            try {
              await remove.mutateAsync(existing);
              router.back();
            } catch (e) {
              setFormError(friendlyError(e));
            }
          },
        },
      ],
    );
  }

  const busy = save.isPending || remove.isPending;
  const saveLabel =
    progress && progress.total > 0
      ? `Subiendo fotos ${Math.min(progress.done + 1, progress.total)} de ${progress.total}…`
      : 'Guardar';

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: 8 }}>
        <Text variant="h3">Fotos</Text>
        <Text variant="small" muted>
          Hasta {MAX_WORK_IMAGES}. La primera es la portada. Se comprimen antes de subir.
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingVertical: 4 }}
        >
          {images.map((img, i) => {
            const uri = img.kind === 'new' ? img.localUri : publicImageUrl(img.storage_path);
            return (
              <View key={img.kind === 'new' ? img.key : img.id} style={{ width: 120, gap: 6 }}>
                <View
                  style={{
                    width: 120,
                    height: 120,
                    borderRadius: 14,
                    overflow: 'hidden',
                    backgroundColor: t.colors.border,
                  }}
                >
                  {uri ? (
                    <Image
                      source={uri}
                      style={{ flex: 1 }}
                      contentFit="cover"
                      accessibilityLabel={`Foto ${i + 1}`}
                    />
                  ) : null}
                  {i === 0 ? (
                    <View
                      style={{
                        position: 'absolute',
                        left: 6,
                        top: 6,
                        backgroundColor: t.colors.surface,
                        borderRadius: 999,
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                      }}
                    >
                      <Text variant="small">Portada</Text>
                    </View>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <IconBtn
                    icon="chevron-back"
                    label={`Mover foto ${i + 1} a la izquierda`}
                    disabled={i === 0}
                    onPress={() => setImages((l) => move(l, i, i - 1))}
                  />
                  <IconBtn
                    icon="trash-outline"
                    label={`Quitar foto ${i + 1}`}
                    onPress={() => setImages((l) => l.filter((_, j) => j !== i))}
                    danger
                  />
                  <IconBtn
                    icon="chevron-forward"
                    label={`Mover foto ${i + 1} a la derecha`}
                    disabled={i === images.length - 1}
                    onPress={() => setImages((l) => move(l, i, i + 1))}
                  />
                </View>
              </View>
            );
          })}
        </ScrollView>
        {remaining > 0 ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              style={{ flex: 1 }}
              title="Cámara"
              icon={<Ionicons name="camera-outline" size={18} color={t.colors.text} />}
              onPress={() => addFrom('camera')}
              disabled={busy}
            />
            <Button
              style={{ flex: 1 }}
              title="Galería"
              icon={<Ionicons name="images-outline" size={18} color={t.colors.text} />}
              onPress={() => addFrom('library')}
              disabled={busy}
            />
          </View>
        ) : (
          <Text variant="small" muted>
            Has llegado al máximo de fotos.
          </Text>
        )}
        <FormError message={errors.images} />
      </View>

      <TextField
        label="Título"
        value={values.title}
        onChangeText={(v) => set('title', v)}
        error={errors.title}
        maxLength={120}
        placeholder="Lámina botánica en acuarela"
      />
      <TextField
        label="Descripción (opcional)"
        value={values.description}
        onChangeText={(v) => set('description', v)}
        error={errors.description}
        multiline
        maxLength={5000}
        placeholder="Qué se hizo, materiales, plazos…"
      />
      <TextField
        label="Categoría (opcional)"
        value={values.category}
        onChangeText={(v) => set('category', v)}
        error={errors.category}
        maxLength={60}
        placeholder="Retratos, Cerámica, Joyería…"
      />
      {categories.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {categories.map((c) => (
            <Pill
              key={c}
              label={c}
              selected={values.category === c}
              onPress={() => set('category', c)}
            />
          ))}
        </View>
      ) : null}

      <Card style={{ gap: 8 }}>
        <SwitchRow
          label="Publicado en tu web"
          description={
            values.published
              ? 'Se verá en tu página al guardar.'
              : 'Se guarda como borrador: solo lo ves tú.'
          }
          value={values.published}
          onChange={(v) => set('published', v)}
        />
        <SwitchRow
          label="Publicar también en redes"
          description={
            networks.length
              ? `En ${networks.map((n) => socialNetworkLabels[n]).join(', ')}.`
              : 'Activa tus redes en Ajustes para usar esta opción.'
          }
          value={networks.length > 0 && values.publish_to_social}
          onChange={(v) => set('publish_to_social', v)}
          disabled={!networks.length}
        />
        {networks.length > 0 && values.publish_to_social ? (
          <>
            <TextField
              label="Texto para redes (opcional)"
              value={values.social_text}
              onChangeText={(v) => set('social_text', v)}
              error={errors.social_text}
              multiline
              maxLength={2200}
              hint="Si lo dejas vacío, usaremos el título y la descripción."
            />
            <Button
              title="✨ Sugerir texto con Claude"
              onPress={() => {
                if (values.title.trim().length < 2)
                  return setErrors((e) => ({ ...e, title: 'Escribe primero un título' }));
                suggest.mutate({
                  title: values.title,
                  description: values.description || undefined,
                  category: values.category || undefined,
                });
              }}
              loading={suggest.isPending}
              disabled={busy}
            />
            <FormError message={suggest.error ? friendlyError(suggest.error) : null} />
            {suggest.data?.variants.map((v) => (
              <Card key={v.tone} style={{ gap: 8, backgroundColor: t.colors.background }}>
                <Text variant="label" muted>
                  Propuesta {v.tone}
                </Text>
                <Text variant="small">{v.text}</Text>
                <Button
                  title="Usar este texto"
                  variant="ghost"
                  onPress={() => {
                    set('social_text', v.text);
                    suggest.reset();
                  }}
                />
              </Card>
            ))}
            {suggest.data ? (
              <Text variant="small" muted>
                Revisa y edita el texto antes de guardar: Claude puede equivocarse.
              </Text>
            ) : null}
          </>
        ) : null}
      </Card>

      {existing?.social.length ? (
        <Card style={{ gap: 10 }}>
          <Text variant="h3">Publicación en redes</Text>
          <SocialStatusList posts={existing.social} />
          {existing.social.some((p) => p.status === 'error') ? (
            <Button
              title="Reintentar las que fallaron"
              onPress={() =>
                publish.mutate(
                  {
                    workId: existing.id,
                    retry: existing.social
                      .filter((p) => p.status === 'error')
                      .map((p) => p.network),
                  },
                  { onError: (e) => setFormError(friendlyError(e)) },
                )
              }
              loading={publish.isPending}
              disabled={busy}
            />
          ) : null}
        </Card>
      ) : null}

      <FormError message={formError} />
      <Button
        title={saveLabel}
        variant="primary"
        onPress={onSave}
        loading={busy && !progress}
        disabled={busy}
      />
      {existing ? (
        <Button title="Borrar trabajo" variant="danger" onPress={onDelete} disabled={busy} />
      ) : null}
    </Screen>
  );
}

function IconBtn({
  icon,
  label,
  onPress,
  disabled,
  danger,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: t.colors.surface,
        borderWidth: 1,
        borderColor: t.colors.border,
        opacity: disabled ? 0.35 : 1,
      }}
    >
      <Ionicons name={icon} size={18} color={danger ? t.colors.danger : t.colors.text} />
    </Pressable>
  );
}
