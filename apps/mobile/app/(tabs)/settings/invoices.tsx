import { useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { formatEuros } from '@komadeck/shared/types';
import { Card, EmptyState, ErrorState, LoadingState, Pill, Screen, Text } from '@/components/ui';
import { useBilling } from '@/api/billing';
import { DepositItem, InvoiceItem } from '@/features/billing/components';
import { billingSummary } from '@/features/billing/logic';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';

type Tab = 'invoices' | 'deposits';

export default function InvoicesScreen() {
  const { business } = useAuth();
  const businessId = business!.id;
  const billing = useBilling(businessId);
  const [tab, setTab] = useState<Tab>('invoices');

  if (billing.isPending) return <LoadingState />;
  if (billing.isError)
    return (
      <Screen scroll={false}>
        <ErrorState message={friendlyError(billing.error)} onRetry={() => billing.refetch()} />
      </Screen>
    );
  const { deposits, invoices } = billing.data;
  const s = billingSummary(deposits, invoices);

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Facturas y señales' }} />
      <Card style={{ gap: 4 }}>
        <Text variant="bodyStrong">
          Por cobrar en facturas: {formatEuros(s.unpaidInvoicesCents)} ({s.unpaidInvoicesCount})
        </Text>
        <Text variant="bodyStrong">
          Señales pendientes: {formatEuros(s.pendingDepositsCents)} ({s.pendingDepositsCount})
        </Text>
        <Text variant="small" muted>
          Para pedir una señal o hacer una factura, entra en la ficha del cliente.
        </Text>
      </Card>
      <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="tablist">
        <Pill
          label={`Facturas (${invoices.length})`}
          selected={tab === 'invoices'}
          onPress={() => setTab('invoices')}
        />
        <Pill
          label={`Señales (${deposits.length})`}
          selected={tab === 'deposits'}
          onPress={() => setTab('deposits')}
        />
      </View>
      {tab === 'invoices' ? (
        invoices.length ? (
          <Card style={{ paddingTop: 4 }}>
            {invoices.map((i) => (
              <InvoiceItem key={i.id} invoice={i} showClient />
            ))}
          </Card>
        ) : (
          <EmptyState
            icon="document-text-outline"
            title="Aún no has emitido facturas"
            description="Abre un cliente y pulsa «Nueva factura»."
          />
        )
      ) : deposits.length ? (
        <Card style={{ paddingTop: 4 }}>
          {deposits.map((d) => (
            <DepositItem key={d.id} deposit={d} businessId={businessId} showClient />
          ))}
        </Card>
      ) : (
        <EmptyState
          icon="card-outline"
          title="Aún no has pedido señales"
          description="Abre un cliente y pulsa «Pedir señal»."
        />
      )}
    </Screen>
  );
}
