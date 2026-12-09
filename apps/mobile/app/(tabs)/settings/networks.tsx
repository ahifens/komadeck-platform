import { AdminGate } from '@/features/admin/AdminGate';
import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { businessContactSchema } from '@komadeck/shared/schemas';
import { socialNetworkLabels, socialNetworks, type SocialNetwork } from '@komadeck/shared/types';
import { Button, Card, FormError, Screen, SwitchRow, Text, TextField } from '@/components/ui';
import { useUpdateBusiness } from '@/api/business';
import { zodFieldErrors, type FieldErrors } from '@/hooks/useZodForm';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';

function NetworksScreenContent() {
  const { business } = useAuth();
  const b = business!;
  const update = useUpdateBusiness();
  const [links, setLinks] = useState<Partial<Record<SocialNetwork, string>>>({
    instagram: b.social_links.instagram ?? '',
    facebook: b.social_links.facebook ?? '',
    linkedin: b.social_links.linkedin ?? '',
  });
  const [connected, setConnected] = useState<SocialNetwork[]>(b.connected_networks);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function onSave() {
    setFormError(null);
    const parsed = businessContactSchema
      .pick({ social_links: true, connected_networks: true })
      .safeParse({ social_links: links, connected_networks: connected });
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    // Conserva otras redes (TikTok, X…) y sustituye las tres editables: vacío = quitar enlace.
    const others = Object.fromEntries(
      Object.entries(b.social_links).filter(([k]) => !socialNetworks.includes(k as SocialNetwork)),
    );
    const edited = Object.fromEntries(
      Object.entries(parsed.data.social_links).filter(([, v]) => !!v),
    );
    try {
      await update.mutateAsync({
        social_links: { ...others, ...edited },
        connected_networks: parsed.data.connected_networks,
      });
      router.back();
    } catch (e) {
      setFormError(friendlyError(e));
    }
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Redes' }} />
      <Text muted>
        Los enlaces aparecen en tu página pública. Con la publicación automática activada, tus
        trabajos se publican en esa red a través de Make (lo configuraremos en la última fase).
      </Text>
      {socialNetworks.map((n) => (
        <Card key={n} style={{ gap: 10 }}>
          <TextField
            label={`Enlace a tu ${socialNetworkLabels[n]}`}
            value={links[n] ?? ''}
            onChangeText={(v) => {
              setLinks((l) => ({ ...l, [n]: v }));
              setErrors((e) => ({ ...e, [`social_links.${n}`]: undefined }));
            }}
            error={errors[`social_links.${n}`]}
            autoCapitalize="none"
            keyboardType="url"
            placeholder="https://"
          />
          <SwitchRow
            label={`Publicar mis trabajos en ${socialNetworkLabels[n]}`}
            value={connected.includes(n)}
            onChange={(on) =>
              setConnected((c) => (on ? [...new Set([...c, n])] : c.filter((x) => x !== n)))
            }
          />
        </Card>
      ))}
      <FormError message={formError} />
      <Button title="Guardar" variant="primary" onPress={onSave} loading={update.isPending} />
    </Screen>
  );
}

/** Panel de administración: hace falta el PIN (dueño y administradores). */
export default function NetworksScreen() {
  return (
    <AdminGate title="Redes">
      <NetworksScreenContent />
    </AdminGate>
  );
}
