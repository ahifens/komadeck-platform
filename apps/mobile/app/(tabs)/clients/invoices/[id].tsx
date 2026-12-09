import { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { email as emailSchema } from '@komadeck/shared/schemas';
import { PAYMENT_METHOD_LABELS, formatEuros, type PaymentMethod } from '@komadeck/shared/types';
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
import { useInvoice, useInvoicePdf, useMarkInvoicePaid, useSendInvoice } from '@/api/billing';
import { invoiceLabel } from '@/features/billing/logic';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

const dateEs = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const METHODS: PaymentMethod[] = ['transfer', 'bizum', 'card', 'cash'];

export default function InvoiceScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { business } = useAuth();
  const businessId = business!.id;
  const invoice = useInvoice(businessId, id);
  const pdf = useInvoicePdf();
  const send = useSendInvoice(businessId);
  const markPaid = useMarkInvoicePaid(businessId);
  const [to, setTo] = useState('');
  const [toError, setToError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);

  if (invoice.isPending) return <LoadingState />;
  if (invoice.isError)
    return (
      <Screen scroll={false}>
        <ErrorState message={friendlyError(invoice.error)} onRetry={() => invoice.refetch()} />
      </Screen>
    );
  const i = invoice.data;

  async function openPdf() {
    setError(null);
    try {
      const r = await pdf.mutateAsync(i.id);
      if (r.url) await Linking.openURL(r.url);
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  async function sendEmail() {
    setError(null);
    let address: string | undefined;
    if (to.trim()) {
      const p = emailSchema.safeParse(to);
      if (!p.success) return setToError(p.error.issues[0]?.message);
      address = p.data;
    } else if (!i.customer.email) {
      return setToError('Escribe el email al que enviarla');
    }
    setToError(undefined);
    try {
      const r = await send.mutateAsync({ invoiceId: i.id, to: address });
      if (r.delivery === 'sent')
        Alert.alert('Factura enviada', `Enviada a ${r.to} con el PDF adjunto.`);
      else Alert.alert('No se ha enviado', r.error ?? 'Inténtalo de nuevo.');
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: i.number }} />
      <Card style={{ gap: 6 }}>
        <Text variant="h2">{formatEuros(i.total_cents)}</Text>
        <Text variant="bodyStrong">{invoiceLabel(i)}</Text>
        <Text variant="small" muted>
          {i.customer.name} · emitida el {dateEs(i.issue_date)}
          {i.due_date ? ` · vence el ${dateEs(i.due_date)}` : ''}
        </Text>
        {i.sent_at ? (
          <Text variant="small" muted>
            Enviada a {i.sent_to} el {dateEs(i.sent_at)}
          </Text>
        ) : null}
        {i.paid_at ? (
          <Text variant="small" muted>
            Cobrada el {dateEs(i.paid_at)}
            {i.payment_method ? ` · ${PAYMENT_METHOD_LABELS[i.payment_method]}` : ''}
          </Text>
        ) : null}
      </Card>

      <Card style={{ gap: 8 }}>
        <Text variant="h3">Detalle</Text>
        {i.lines.map((l, n) => (
          <View key={n} style={{ flexDirection: 'row', gap: 8 }}>
            <Text style={{ flex: 1 }}>
              {String(l.quantity).replace('.', ',')} × {l.concept}
            </Text>
            <Text>{formatEuros(l.total_cents)}</Text>
          </View>
        ))}
        <View style={{ height: 1, backgroundColor: t.colors.border, marginVertical: 4 }} />
        <Text muted>Base imponible: {formatEuros(i.subtotal_cents)}</Text>
        <Text muted>
          IVA {Number(i.vat_rate)} %: {formatEuros(i.vat_cents)}
        </Text>
        {Number(i.irpf_rate) > 0 ? (
          <Text muted>
            IRPF −{Number(i.irpf_rate)} %: −{formatEuros(i.irpf_cents)}
          </Text>
        ) : null}
        {i.deposit_cents > 0 ? (
          <Text muted>Señal ya pagada: −{formatEuros(i.deposit_cents)}</Text>
        ) : null}
      </Card>

      <Button
        title="Ver PDF"
        icon={<Ionicons name="document-outline" size={18} color={t.colors.text} />}
        onPress={openPdf}
        loading={pdf.isPending}
      />

      <Card style={{ gap: 10 }}>
        <Text variant="h3">Enviar por correo</Text>
        <TextField
          label={
            i.customer.email ? `Otro email (si no, a ${i.customer.email})` : 'Email del cliente'
          }
          value={to}
          onChangeText={(v) => {
            setTo(v);
            setToError(undefined);
          }}
          autoCapitalize="none"
          keyboardType="email-address"
          error={toError}
        />
        <Button
          title={i.sent_at ? 'Volver a enviar' : 'Enviar factura'}
          variant="primary"
          onPress={sendEmail}
          loading={send.isPending}
        />
      </Card>

      {i.status !== 'paid' ? (
        <Card style={{ gap: 10 }}>
          <Button
            title="Marcar como cobrada"
            onPress={() => setChoosing((c) => !c)}
            icon={<Ionicons name="checkmark-circle-outline" size={18} color={t.colors.text} />}
          />
          {choosing ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {METHODS.map((m) => (
                <Pill
                  key={m}
                  label={PAYMENT_METHOD_LABELS[m]}
                  onPress={() =>
                    markPaid.mutate(
                      { id: i.id, method: m },
                      {
                        onSuccess: () => setChoosing(false),
                        onError: (e) => setError(friendlyError(e)),
                      },
                    )
                  }
                />
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}
      <FormError message={error} />
      <Text variant="small" muted style={{ textAlign: 'center' }}>
        Las facturas emitidas no se pueden modificar ni borrar. Si hay un error, habla con tu
        gestoría para hacer una factura rectificativa.
      </Text>
    </Screen>
  );
}
