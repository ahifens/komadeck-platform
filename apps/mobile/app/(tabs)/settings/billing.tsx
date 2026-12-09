import { useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { Stack } from 'expo-router';
import { billingProfileSchema } from '@komadeck/shared/schemas';
import { IRPF_RATES, VAT_RATES } from '@komadeck/shared/types';
import {
  Button,
  Card,
  ErrorState,
  FormError,
  LoadingState,
  Pill,
  Screen,
  Text,
  TextField,
} from '@/components/ui';
import { useBillingProfile, useSaveBillingProfile, useStripeConnect } from '@/api/billing';
import { AdminGate } from '@/features/admin/AdminGate';
import { zodFieldErrors, type FieldErrors } from '@/hooks/useZodForm';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

type Form = {
  legal_name: string;
  tax_id: string;
  address: string;
  postal_code: string;
  city: string;
  province: string;
  iban: string;
  invoice_prefix: string;
  default_vat: number;
  default_irpf: number;
  deposit_percent: string;
  payment_terms: string;
};

function BillingScreenContent() {
  const t = useTheme();
  const { business } = useAuth();
  const businessId = business!.id;
  const profile = useBillingProfile(businessId);
  const save = useSaveBillingProfile(businessId);
  const connect = useStripeConnect(businessId);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [stripeError, setStripeError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const p = profile.data;
  useEffect(() => {
    if (profile.isSuccess)
      setForm({
        legal_name: p?.legal_name ?? business!.name.replace(/\s*\(demo\)$/i, ''),
        tax_id: p?.tax_id ?? '',
        address: p?.address ?? '',
        postal_code: p?.postal_code ?? '',
        city: p?.city ?? business!.city ?? '',
        province: p?.province ?? '',
        iban: p?.iban ?? '',
        invoice_prefix: p?.invoice_prefix ?? 'F',
        default_vat: Number(p?.default_vat ?? 21),
        default_irpf: Number(p?.default_irpf ?? 0),
        deposit_percent: String(p?.deposit_percent ?? 30),
        payment_terms: p?.payment_terms ?? '',
      });
  }, [profile.isSuccess, p, business]);

  // Al volver de Stripe, comprueba si la cuenta ya puede cobrar.
  const accountId = p?.stripe_account_id;
  const enabled = p?.stripe_charges_enabled;
  const refresh = connect.mutate;
  useEffect(() => {
    if (!accountId || enabled) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh('refresh');
    });
    return () => sub.remove();
  }, [accountId, enabled, refresh]);

  if (profile.isPending || !form) return <LoadingState />;
  if (profile.isError)
    return (
      <Screen scroll={false}>
        <ErrorState message={friendlyError(profile.error)} onRetry={() => profile.refetch()} />
      </Screen>
    );

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => (f ? { ...f, [k]: v } : f));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function submit() {
    setFormError(null);
    const parsed = billingProfileSchema.safeParse({
      ...form,
      deposit_percent: Number(form!.deposit_percent),
    });
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    try {
      await save.mutateAsync(parsed.data);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setFormError(friendlyError(e));
    }
  }

  async function startStripe() {
    setStripeError(null);
    try {
      const r = await connect.mutateAsync('onboard');
      if (r.url) await Linking.openURL(r.url);
    } catch (e) {
      setStripeError(friendlyError(e));
    }
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Facturación y cobros' }} />
      <Card style={{ gap: 12 }}>
        <Text variant="h3">Tus datos fiscales</Text>
        <Text variant="small" muted>
          Salen en cada factura. Cambiarlos no modifica las facturas ya emitidas.
        </Text>
        <TextField
          label="Nombre completo o razón social"
          value={form.legal_name}
          onChangeText={(v) => set('legal_name', v)}
          error={errors.legal_name}
        />
        <TextField
          label="NIF / NIE / CIF"
          value={form.tax_id}
          onChangeText={(v) => set('tax_id', v)}
          autoCapitalize="characters"
          error={errors.tax_id}
        />
        <TextField
          label="Dirección fiscal"
          value={form.address}
          onChangeText={(v) => set('address', v)}
          error={errors.address}
        />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <TextField
              label="Código postal"
              value={form.postal_code}
              onChangeText={(v) => set('postal_code', v)}
              keyboardType="number-pad"
              maxLength={5}
              error={errors.postal_code}
            />
          </View>
          <View style={{ flex: 2 }}>
            <TextField
              label="Población"
              value={form.city}
              onChangeText={(v) => set('city', v)}
              error={errors.city}
            />
          </View>
        </View>
        <TextField
          label="Provincia (opcional)"
          value={form.province}
          onChangeText={(v) => set('province', v)}
        />
        <TextField
          label="IBAN para transferencias (opcional)"
          value={form.iban}
          onChangeText={(v) => set('iban', v)}
          autoCapitalize="characters"
          error={errors.iban}
          hint="Aparece en la factura para que te paguen por transferencia."
        />
        <TextField
          label="Forma de pago (opcional)"
          value={form.payment_terms}
          onChangeText={(v) => set('payment_terms', v)}
          placeholder="Transferencia en 15 días"
          multiline
        />
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="h3">Valores por defecto</Text>
        <Text variant="label">IVA</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {VAT_RATES.map((r) => (
            <Pill
              key={r}
              label={`${r} %`}
              selected={form.default_vat === r}
              onPress={() => set('default_vat', r)}
            />
          ))}
        </View>
        <Text variant="label">Retención de IRPF</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {IRPF_RATES.map((r) => (
            <Pill
              key={r}
              label={r === 0 ? 'Sin retención' : `${r} %`}
              selected={form.default_irpf === r}
              onPress={() => set('default_irpf', r)}
            />
          ))}
        </View>
        <TextField
          label="Señal habitual (%)"
          value={form.deposit_percent}
          onChangeText={(v) => set('deposit_percent', v.replace(/\D/g, '').slice(0, 3))}
          keyboardType="number-pad"
          error={errors.deposit_percent}
        />
        <TextField
          label="Serie de las facturas"
          value={form.invoice_prefix}
          onChangeText={(v) => set('invoice_prefix', v.toUpperCase())}
          autoCapitalize="characters"
          maxLength={4}
          error={errors.invoice_prefix}
          hint={`Tus facturas se numeran ${form.invoice_prefix || 'F'}${new Date().getFullYear()}-0001, -0002…`}
        />
        <FormError message={formError} />
        <Button
          title={saved ? 'Guardado ✓' : 'Guardar datos'}
          variant="primary"
          onPress={submit}
          loading={save.isPending}
        />
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="h3">Cobrar señales con tarjeta (Stripe)</Text>
        {enabled ? (
          <Text color={t.colors.success} variant="bodyStrong">
            ✓ Stripe conectado: tus clientes ya pueden pagar señales con tarjeta.
          </Text>
        ) : (
          <Text variant="small" muted>
            El dinero llega directamente a tu propia cuenta de Stripe (KomaDeck no lo toca). Stripe
            te pedirá tus datos y tu cuenta bancaria; tarda unos minutos.
            {accountId ? ' Has empezado el alta pero falta terminarla.' : ''}
          </Text>
        )}
        <FormError message={stripeError} />
        {!enabled ? (
          <Button
            title={accountId ? 'Terminar el alta en Stripe' : 'Conectar Stripe'}
            onPress={startStripe}
            disabled={!p}
            loading={connect.isPending}
          />
        ) : null}
        {!p ? (
          <Text variant="small" muted>
            Guarda primero tus datos fiscales.
          </Text>
        ) : null}
        {accountId && !enabled ? (
          <Button
            title="Ya he terminado: comprobar"
            variant="ghost"
            onPress={() => connect.mutate('refresh')}
          />
        ) : null}
      </Card>
    </Screen>
  );
}

export default function BillingScreen() {
  return (
    <AdminGate title="Facturación y cobros">
      <BillingScreenContent />
    </AdminGate>
  );
}
