import { useState } from 'react';
import { Alert, Pressable, Share, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  PAYMENT_METHOD_LABELS,
  formatEuros,
  type DepositRow,
  type InvoiceRow,
} from '@komadeck/shared/types';
import { Button, Pill, Text } from '@/components/ui';
import { useCancelDeposit, useMarkDepositPaid, useRenewDepositLink } from '@/api/billing';
import { friendlyError } from '@/lib/errors';
import { useTheme } from '@/theme';
import { depositResultMessage, depositView, invoiceLabel } from './logic';

const MANUAL_METHODS = ['transfer', 'bizum', 'cash'] as const;

function StatusDot({ tone }: { tone: 'ok' | 'wait' | 'off' }) {
  const t = useTheme();
  const color =
    tone === 'ok' ? t.colors.success : tone === 'wait' ? t.colors.accentText : t.colors.textMuted;
  return (
    <Ionicons
      name={
        tone === 'ok'
          ? 'checkmark-circle'
          : tone === 'wait'
            ? 'time-outline'
            : 'close-circle-outline'
      }
      size={18}
      color={color}
      accessibilityElementsHidden
    />
  );
}

export function DepositItem({
  deposit: d,
  businessId,
  showClient,
}: {
  deposit: DepositRow & { client?: { name: string } };
  businessId: string;
  showClient?: boolean;
}) {
  const t = useTheme();
  const v = depositView(d);
  const [choosing, setChoosing] = useState(false);
  const markPaid = useMarkDepositPaid(businessId);
  const cancel = useCancelDeposit(businessId);
  const renew = useRenewDepositLink(businessId);

  async function renewLink() {
    try {
      const r = await renew.mutateAsync({ deposit_id: d.id, send_email: true });
      const m = depositResultMessage(r);
      Alert.alert(m.title, m.body);
    } catch (e) {
      Alert.alert('No se pudo crear el enlace', friendlyError(e));
    }
  }

  function confirmCancel() {
    Alert.alert('¿Anular la señal?', 'El enlace de pago dejará de funcionar.', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Anular',
        style: 'destructive',
        onPress: () =>
          cancel.mutate(d.id, { onError: (e) => Alert.alert('Error', friendlyError(e)) }),
      },
    ]);
  }

  return (
    <View
      style={{ gap: 8, paddingVertical: 10, borderTopWidth: 1, borderColor: t.colors.border }}
      accessibilityLabel={`Señal ${d.concept}: ${formatEuros(d.amount_cents)}, ${v.label}`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <StatusDot tone={v.tone} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">
            {showClient && d.client ? `${d.client.name} · ` : ''}Señal {formatEuros(d.amount_cents)}
          </Text>
          <Text variant="small" muted numberOfLines={2}>
            {d.concept} · {d.percent} % de {formatEuros(d.total_cents)}
          </Text>
          <Text variant="small" muted>
            {v.label}
          </Text>
        </View>
      </View>
      {v.canPay ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {d.checkout_url && !v.linkExpired ? (
            <Pill
              label="Compartir enlace"
              onPress={() =>
                void Share.share({
                  message: `Enlace para pagar la señal (${formatEuros(d.amount_cents)}): ${d.checkout_url}`,
                })
              }
            />
          ) : (
            <Pill
              label={renew.isPending ? 'Creando…' : 'Crear enlace de pago'}
              onPress={renewLink}
            />
          )}
          <Pill label="Marcar pagada" selected={choosing} onPress={() => setChoosing((c) => !c)} />
          <Pill label="Anular" onPress={confirmCancel} />
        </View>
      ) : null}
      {choosing ? (
        <View style={{ gap: 6 }}>
          <Text variant="small" muted>
            ¿Cómo te ha pagado?
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {MANUAL_METHODS.map((m) => (
              <Pill
                key={m}
                label={PAYMENT_METHOD_LABELS[m]}
                onPress={() =>
                  markPaid.mutate(
                    { id: d.id, method: m },
                    {
                      onSuccess: () => setChoosing(false),
                      onError: (e) => Alert.alert('Error', friendlyError(e)),
                    },
                  )
                }
              />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function InvoiceItem({
  invoice: i,
  showClient,
}: {
  invoice: InvoiceRow & { client?: { name: string } };
  showClient?: boolean;
}) {
  const t = useTheme();
  const label = invoiceLabel(i);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Factura ${i.number}, ${formatEuros(i.total_cents)}, ${label}`}
      onPress={() => router.push(`/clients/invoices/${i.id}`)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 52,
        paddingVertical: 8,
        borderTopWidth: 1,
        borderColor: t.colors.border,
      }}
    >
      <StatusDot tone={i.status === 'paid' ? 'ok' : 'wait'} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">
          {i.number}
          {showClient && i.client ? ` · ${i.client.name}` : ''}
        </Text>
        <Text variant="small" muted>
          {formatEuros(i.total_cents)} · {label}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={t.colors.textMuted} />
    </Pressable>
  );
}

/** Tarjeta «Cobros» de la ficha del cliente. */
export function ClientBillingActions({ clientId }: { clientId: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button
        style={{ flex: 1 }}
        title="Pedir señal"
        icon={<Ionicons name="card-outline" size={18} color={t.colors.text} />}
        onPress={() => router.push({ pathname: '/clients/deposit', params: { clientId } })}
      />
      <Button
        style={{ flex: 1 }}
        title="Nueva factura"
        icon={<Ionicons name="document-text-outline" size={18} color={t.colors.text} />}
        onPress={() => router.push({ pathname: '/clients/invoice-new', params: { clientId } })}
      />
    </View>
  );
}
