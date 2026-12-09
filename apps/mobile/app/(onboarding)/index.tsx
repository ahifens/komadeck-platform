import { useState } from 'react';
import { businessRoleLabels } from '@komadeck/shared/types';
import { useAcceptInvitation, useMyInvitations } from '@/api/team';
import { LoadingState } from '@/components/ui';
import { Switch, View } from 'react-native';
import { socialNetworkLabels, socialNetworks, suggestedSectors } from '@komadeck/shared/types';
import type { SocialNetwork } from '@komadeck/shared/types';
import { Button, Card, Pill, Screen, Text, TextField } from '@/components/ui';
import {
  suggestSlug,
  toBusinessInsert,
  validateStep,
  wizardSteps,
  type WizardValues,
} from '@/features/onboarding/wizard';
import type { FieldErrors } from '@/hooks/useZodForm';
import { useAuth } from '@/providers/AuthProvider';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { env } from '@/lib/env';
import { useTheme } from '@/theme';

function BusinessWizard() {
  const t = useTheme();
  const { session, refreshBusiness, signOut } = useAuth();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<WizardValues>({
    name: '',
    slug: '',
    sector: '',
    city: '',
    contact_email: session?.user.email ?? '',
    social_links: {},
    connected_networks: [],
  });
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const current = wizardSteps[step]!;
  const isLast = step === wizardSteps.length - 1;
  const webHost = env.webUrl.replace(/^https?:\/\//, '');

  function set<K extends keyof WizardValues>(key: K, value: WizardValues[K]) {
    setValues((v) => {
      const next = { ...v, [key]: value };
      if (key === 'name' && !slugTouched) next.slug = suggestSlug(String(value ?? ''));
      return next;
    });
    setErrors((e) => ({ ...e, [key as string]: undefined }));
  }

  function setSocial(network: SocialNetwork, url: string) {
    setValues((v) => ({ ...v, social_links: { ...(v.social_links ?? {}), [network]: url } }));
    setErrors((e) => ({ ...e, [`social_links.${network}`]: undefined }));
  }

  function toggleNetwork(network: SocialNetwork, on: boolean) {
    setValues((v) => {
      const list = new Set(v.connected_networks ?? []);
      if (on) list.add(network);
      else list.delete(network);
      return { ...v, connected_networks: [...list] };
    });
  }

  async function next() {
    setFormError(null);
    const stepErrors = validateStep(step, values);
    if (stepErrors) return setErrors(stepErrors);

    if (current.key === 'basics') {
      setBusy(true);
      const { data, error } = await supabase
        .from('public_businesses')
        .select('id')
        .eq('slug', values.slug ?? '')
        .maybeSingle();
      setBusy(false);
      if (error) return setFormError(friendlyError(error));
      if (data) return setErrors({ slug: 'Esa dirección ya está en uso. Elige otra.' });
    }

    if (!isLast) return setStep((s) => s + 1);

    // Último paso: crear el negocio.
    if (!session) return;
    setBusy(true);
    try {
      const { error } = await supabase
        .from('businesses')
        .insert(toBusinessInsert(values, session.user.id));
      if (error) throw error;
      await refreshBusiness(); // el layout raíz lleva a las pestañas
    } catch (e) {
      setFormError(friendlyError(e));
      if (friendlyError(e).includes('dirección')) setStep(0);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View
        style={{ flexDirection: 'row', gap: 6 }}
        accessibilityRole="progressbar"
        accessibilityLabel={`Paso ${step + 1} de ${wizardSteps.length}`}
        accessibilityValue={{ min: 1, max: wizardSteps.length, now: step + 1 }}
      >
        {wizardSteps.map((s, i) => (
          <View
            key={s.key}
            style={{
              flex: 1,
              height: 6,
              borderRadius: t.radius.pill,
              backgroundColor: i <= step ? t.colors.accent : t.colors.border,
            }}
          />
        ))}
      </View>

      <Text variant="small" muted>
        Paso {step + 1} de {wizardSteps.length}
      </Text>
      <Text variant="h2">{current.title}</Text>
      <Text muted>{current.subtitle}</Text>

      {current.key === 'basics' && (
        <>
          <TextField
            label="Nombre del negocio"
            value={values.name}
            onChangeText={(v) => set('name', v)}
            error={errors.name}
            placeholder="Estudio Lumen"
          />
          <TextField
            label="Dirección de tu página"
            prefix={`${webHost}/`}
            value={values.slug}
            onChangeText={(v) => {
              setSlugTouched(true);
              set('slug', v.toLowerCase());
            }}
            error={errors.slug}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text variant="label">Sector</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {suggestedSectors.map((s) => (
              <Pill
                key={s}
                label={s}
                selected={values.sector === s}
                onPress={() => set('sector', s)}
              />
            ))}
          </View>
          {values.sector === 'Otro' ||
          (values.sector && !suggestedSectors.includes(values.sector as never)) ? (
            <TextField
              label="¿Cuál?"
              value={values.sector === 'Otro' ? '' : values.sector}
              onChangeText={(v) => set('sector', v)}
            />
          ) : null}
          {errors.sector ? <Text color={t.colors.danger}>{errors.sector}</Text> : null}
          <TextField
            label="Ciudad"
            value={values.city}
            onChangeText={(v) => set('city', v)}
            error={errors.city}
          />
        </>
      )}

      {current.key === 'profile' && (
        <>
          <TextField
            label="Frase corta (opcional)"
            value={values.tagline}
            onChangeText={(v) => set('tagline', v)}
            error={errors.tagline}
            hint={`${(values.tagline ?? '').length}/140`}
            placeholder="Ilustración por encargo y cerámica hecha a mano"
            maxLength={140}
          />
          <TextField
            label="Descripción (opcional)"
            value={values.description}
            onChangeText={(v) => set('description', v)}
            error={errors.description}
            multiline
            maxLength={2000}
            placeholder="Cuenta a qué te dedicas, dónde trabajas y qué te hace diferente."
          />
        </>
      )}

      {current.key === 'contact' && (
        <>
          <TextField
            label="Email de contacto"
            value={values.contact_email}
            onChangeText={(v) => set('contact_email', v)}
            error={errors.contact_email}
            hint="Aquí te avisaremos de los mensajes nuevos."
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextField
            label="Teléfono (opcional)"
            value={values.phone}
            onChangeText={(v) => set('phone', v)}
            error={errors.phone}
            keyboardType="phone-pad"
          />
          <TextField
            label="Web (opcional)"
            value={values.website}
            onChangeText={(v) => set('website', v)}
            error={errors.website}
            autoCapitalize="none"
            keyboardType="url"
            placeholder="https://"
          />
          {socialNetworks.map((n) => (
            <Card key={n} style={{ gap: 10 }}>
              <TextField
                label={`${socialNetworkLabels[n]} (opcional)`}
                value={values.social_links?.[n] ?? ''}
                onChangeText={(v) => setSocial(n, v)}
                error={errors[`social_links.${n}`]}
                autoCapitalize="none"
                keyboardType="url"
                placeholder="https://"
              />
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <Text variant="small" style={{ flex: 1 }}>
                  Publicar mis trabajos en {socialNetworkLabels[n]}
                </Text>
                <Switch
                  accessibilityLabel={`Publicar en ${socialNetworkLabels[n]}`}
                  value={values.connected_networks?.includes(n) ?? false}
                  onValueChange={(on) => toggleNetwork(n, on)}
                  trackColor={{ true: t.palette.pink, false: t.colors.border }}
                />
              </View>
            </Card>
          ))}
        </>
      )}

      {current.key === 'review' && (
        <Card style={{ gap: 8 }}>
          <Text variant="h3">{values.name}</Text>
          <Text color={t.colors.accentText}>
            {webHost}/{values.slug}
          </Text>
          <Text muted>
            {values.sector} · {values.city}
          </Text>
          {values.tagline ? <Text>{values.tagline}</Text> : null}
          <Text variant="small" muted>
            Contacto: {values.contact_email}
          </Text>
          <Text variant="small" muted>
            Redes:{' '}
            {values.connected_networks?.length
              ? values.connected_networks.map((n) => socialNetworkLabels[n]).join(', ')
              : 'ninguna por ahora'}
          </Text>
        </Card>
      )}

      {formError ? (
        <Text color={t.colors.danger} accessibilityRole="alert">
          {formError}
        </Text>
      ) : null}

      <View style={{ gap: 10, marginTop: 'auto' }}>
        <Button
          title={isLast ? 'Crear mi página' : 'Siguiente'}
          variant="primary"
          onPress={next}
          loading={busy}
        />
        {step > 0 ? (
          <Button title="Atrás" onPress={() => setStep((s) => s - 1)} disabled={busy} />
        ) : (
          <Button title="Cerrar sesión" variant="ghost" onPress={signOut} />
        )}
      </View>
    </Screen>
  );
}

/**
 * Alta: si alguien ha invitado a este email, primero se ofrece unirse a su empresa.
 * Si no, o si prefiere crear la suya, se muestra el asistente de alta del negocio.
 */
export default function OnboardingScreen() {
  const t = useTheme();
  const { session, signOut } = useAuth();
  const invitations = useMyInvitations(!!session);
  const accept = useAcceptInvitation();
  const [createOwn, setCreateOwn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (invitations.isPending) return <LoadingState label="Comprobando invitaciones…" />;
  if (createOwn || !invitations.data?.length) return <BusinessWizard />;

  return (
    <Screen>
      <Text variant="h2">Te han invitado</Text>
      <Text muted>
        Únete a la empresa con tu cuenta ({session?.user.email}) para trabajar en su app.
      </Text>
      {invitations.data.map((inv) => (
        <Card key={inv.id} style={{ gap: 10 }}>
          <Text variant="h3">{inv.business_name}</Text>
          <Text variant="small" muted>
            {inv.invited_by_name ? `${inv.invited_by_name} te invita` : 'Te invitan'} como{' '}
            {businessRoleLabels[inv.role].toLowerCase()}.
          </Text>
          <Button
            title="Unirme"
            variant="primary"
            loading={accept.isPending && accept.variables === inv.id}
            onPress={() => {
              setError(null);
              accept.mutate(inv.id, { onError: (e) => setError(friendlyError(e)) });
            }}
          />
        </Card>
      ))}
      {error ? (
        <Text color={t.colors.danger} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <View style={{ gap: 10, marginTop: 'auto' }}>
        <Button title="No, quiero crear mi propio negocio" onPress={() => setCreateOwn(true)} />
        <Button title="Cerrar sesión" variant="ghost" onPress={signOut} />
      </View>
    </Screen>
  );
}
