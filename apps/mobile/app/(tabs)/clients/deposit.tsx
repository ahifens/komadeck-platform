import { useEffect, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { depositDraftSchema } from '@komadeck/shared/schemas';
import { depositAmount, formatEuros, parseEuros } from '@komadeck/shared/types';
import {
  Button,
  Card,
  ErrorState,
  FormError,
  LoadingState,
  Pill,
  Screen,
  SwitchRow,
  Text,
  TextField,
} from '@/components/ui';
import { useBillingProfile, useCreateDeposit } from '@/api/billing';
import { useClient } from '@/api/clients';
import { depositResultMessage } from '@/features/billing/logic';
import { zodFieldErrors, type FieldErrors } from '@/hooks/useZodForm';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';

const PERCENTS = [20, 30, 50, 100];

export default function NewDepositScreen() {
  const { clientId } = useLocalSearchParams<{ clientId: string }>();
  const { business } = useAuth();
  const businessId = business!.id;
  const client = useClient(clientId);
  const profile = useBillingProfile(businessId);
  const create = useCreateDeposit(businessId);

  const [concept, setConcept] = useState('');
  const [price, setPrice] = useState('');
  const [percent, setPercent] = useState('30');
  const [sendEmail, setSendEmail] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const defaultPercent = profile.data?.deposit_percent;
  useEffect(() => {
    if (defaultPercent) setPercent(String(defaultPercent));
  }, [defaultPercent]);

  if (client.isPending || profile.isPending) return <LoadingState />;
  if (client.isError || !client.data)
    return (
      <Screen scroll={false}>
        <ErrorState message={friendlyError(client.error)} onRetry={() => client.refetch()} />
      </Screen>
    );

  const c = client.data.client;
  const totalCents = parseEuros(price);
  const pct = Number(percent);
  const amount = totalCents && pct >= 1 && pct <= 100 ? depositAmount(totalCents, pct) : null;
  const stripeReady = !!profile.data?.stripe_charges_enabled;

  async function submit() {
    setFormError(null);
    const parsed = depositDraftSchema.safeParse({
      client_id: clientId,
      concept,
      total_cents: totalCents ?? -1,
      percent: Number.isInteger(pct) ? pct : -1,
      send_email: sendEmail,
    });
    if (!parsed.success) {
      const e = zodFieldErrors(parsed.error);
      if (totalCents === null) e.total_cents = 'Escribe el precio total (p. ej. 240 o 240,50)';
      return setErrors(e);
    }
    setErrors({});
    try {
      const r = await create.mutateAsync(parsed.data);
      const m = depositResultMessage(r);
      const url = r.url;
      Alert.alert(m.title, m.body, [
        ...(url
          ? [{ text: 'Compartir enlace', onPress: () => void Share.share({ message: url }) }]
          : []),
        { text: 'Listo', onPress: () => router.back() },
      ]);
    } catch (e) {
      setFormError(friendlyError(e));
    }
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Pedir señal' }} />
      <Text muted>
        Para {c.name}. Tu cliente paga una parte por adelantado para reservar el encargo; el resto
        lo cobras al entregar (y lo descuentas en la factura).
      </Text>
      {!stripeReady ? (
        <Card>
          <Text variant="small">
            Aún no puedes cobrar con tarjeta: conecta Stripe en Ajustes › Facturación y cobros.
            Puedes crear la señal igualmente y marcarla como pagada cuando te pague por
            transferencia o Bizum.
          </Text>
        </Card>
      ) : null}
      <Card style={{ gap: 12 }}>
        <TextField
          label="Encargo"
          value={concept}
          onChangeText={setConcept}
          placeholder="Retrato a acuarela 30×40"
          error={errors.concept}
          maxLength={200}
        />
        <TextField
          label="Precio total del encargo (€)"
          value={price}
          onChangeText={setPrice}
          keyboardType="decimal-pad"
          placeholder="240"
          error={errors.total_cents}
        />
        <Text variant="label">Porcentaje de señal</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PERCENTS.map((p) => (
            <Pill
              key={p}
              label={`${p} %`}
              selected={percent === String(p)}
              onPress={() => setPercent(String(p))}
            />
          ))}
        </View>
        <TextField
          label="Otro porcentaje"
          value={percent}
          onChangeText={(v) => setPercent(v.replace(/\D/g, '').slice(0, 3))}
          keyboardType="number-pad"
          error={errors.percent}
        />
        <Text variant="h3" accessibilityLiveRegion="polite">
          Señal: {amount !== null ? formatEuros(amount) : '—'}
        </Text>
        {stripeReady ? (
          <SwitchRow
            label="Enviarle el enlace por correo"
            description={
              c.email ? c.email : 'Este cliente no tiene email: compartirás tú el enlace.'
            }
            value={sendEmail && !!c.email}
            onChange={setSendEmail}
            disabled={!c.email}
          />
        ) : null}
        <FormError message={formError} />
        <Button
          title={stripeReady ? 'Crear enlace de pago' : 'Guardar señal'}
          variant="primary"
          onPress={submit}
          loading={create.isPending}
        />
      </Card>
    </Screen>
  );
}
