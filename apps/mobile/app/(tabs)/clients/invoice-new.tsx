import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { invoiceDraftSchema } from '@komadeck/shared/schemas';
import { IRPF_RATES, VAT_RATES, formatEuros } from '@komadeck/shared/types';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  FormError,
  LoadingState,
  Pill,
  Screen,
  Text,
  TextField,
} from '@/components/ui';
import { useBilling, useBillingProfile, useIssueInvoice } from '@/api/billing';
import { useClient } from '@/api/clients';
import {
  addDaysIso,
  deductibleDeposits,
  draftTotals,
  emptyLine,
  parseLines,
  type DraftLine,
} from '@/features/billing/logic';
import { zodFieldErrors, type FieldErrors } from '@/hooks/useZodForm';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

const DUE_OPTIONS = [
  { label: 'Al recibirla', days: null },
  { label: '15 días', days: 15 },
  { label: '30 días', days: 30 },
];

export default function NewInvoiceScreen() {
  const t = useTheme();
  const { clientId } = useLocalSearchParams<{ clientId: string }>();
  const { business } = useAuth();
  const businessId = business!.id;
  const client = useClient(clientId);
  const profile = useBillingProfile(businessId);
  const billing = useBilling(businessId, clientId);
  const issue = useIssueInvoice(businessId);

  const [rows, setRows] = useState<DraftLine[]>([emptyLine()]);
  const [vat, setVat] = useState(21);
  const [irpf, setIrpf] = useState(0);
  const [exempt, setExempt] = useState('');
  const [dueDays, setDueDays] = useState<number | null>(15);
  const [notes, setNotes] = useState('');
  const [depositIds, setDepositIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const p = profile.data;
  useEffect(() => {
    if (p) {
      setVat(Number(p.default_vat));
      setIrpf(Number(p.default_irpf));
    }
  }, [p]);

  if (client.isPending || profile.isPending || billing.isPending) return <LoadingState />;
  if (client.isError || profile.isError || billing.isError)
    return (
      <Screen scroll={false}>
        <ErrorState
          message={friendlyError(client.error ?? profile.error ?? billing.error)}
          onRetry={() => {
            void client.refetch();
            void profile.refetch();
            void billing.refetch();
          }}
        />
      </Screen>
    );
  if (!p)
    return (
      <Screen scroll={false}>
        <Stack.Screen options={{ title: 'Nueva factura' }} />
        <EmptyState
          icon="document-text-outline"
          title="Faltan tus datos de facturación"
          description="Para emitir facturas necesitas tu nombre o razón social, NIF y dirección fiscal. Los pone el dueño o un administrador en Ajustes › Facturación y cobros."
          actionLabel="Ir a Ajustes"
          onAction={() => router.push('/settings')}
        />
      </Screen>
    );

  const c = client.data!.client;
  const deposits = deductibleDeposits(billing.data.deposits, clientId);
  const depositCents = deposits
    .filter((d) => depositIds.includes(d.id))
    .reduce((s, d) => s + d.amount_cents, 0);
  const totals = draftTotals(rows, vat, irpf, depositCents);

  const setRow = (i: number, patch: Partial<DraftLine>) => {
    setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
    setErrors({});
  };

  async function submit() {
    setFormError(null);
    const { lines, errors: lineErrors } = parseLines(rows);
    if (Object.keys(lineErrors).length) return setErrors(lineErrors);
    const draft = {
      client_id: clientId,
      lines,
      vat_rate: vat,
      irpf_rate: irpf,
      vat_exempt_reason: vat === 0 ? exempt : undefined,
      due_date: dueDays === null ? undefined : addDaysIso(dueDays),
      notes,
      deposit_ids: depositIds,
    };
    const parsed = invoiceDraftSchema.safeParse(draft);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    if (totals.due_cents < 0) return setFormError('Las señales descontadas superan el total.');
    Alert.alert(
      'Emitir factura',
      `Total ${formatEuros(totals.total_cents)}. Una vez emitida no se puede cambiar ni borrar (lo exige la ley). ¿Seguimos?`,
      [
        { text: 'Revisar', style: 'cancel' },
        {
          text: 'Emitir',
          onPress: async () => {
            try {
              const inv = await issue.mutateAsync(parsed.data);
              router.replace(`/clients/invoices/${inv.id}`);
            } catch (e) {
              setFormError(friendlyError(e));
            }
          },
        },
      ],
    );
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Nueva factura' }} />
      <Card style={{ gap: 4 }}>
        <Text variant="h3">Cliente: {c.name}</Text>
        <Text variant="small" muted>
          {c.tax_id ? `NIF ${c.tax_id}` : 'Sin NIF'} · {c.billing_address || 'sin dirección'}
        </Text>
        {!c.tax_id ? (
          <Text variant="small" muted>
            A un particular puedes facturarle sin NIF hasta 400 €. Si es empresa o autónomo, añade
            su NIF y dirección en su ficha antes de emitir.
          </Text>
        ) : null}
      </Card>

      <Card style={{ gap: 12 }}>
        <Text variant="h3">Conceptos</Text>
        {rows.map((r, i) => (
          <View
            key={i}
            style={{
              gap: 8,
              paddingTop: i ? 12 : 0,
              borderTopWidth: i ? 1 : 0,
              borderColor: t.colors.border,
            }}
          >
            <TextField
              label={`Concepto ${i + 1}`}
              value={r.concept}
              onChangeText={(v) => setRow(i, { concept: v })}
              placeholder="Ilustración de portada"
              error={errors[`lines.${i}.concept`]}
              maxLength={200}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <TextField
                  label="Cantidad"
                  value={r.quantity}
                  onChangeText={(v) => setRow(i, { quantity: v })}
                  keyboardType="decimal-pad"
                  error={errors[`lines.${i}.quantity`]}
                />
              </View>
              <View style={{ flex: 2 }}>
                <TextField
                  label="Precio unidad sin IVA (€)"
                  value={r.price}
                  onChangeText={(v) => setRow(i, { price: v })}
                  keyboardType="decimal-pad"
                  placeholder="120"
                  error={errors[`lines.${i}.price`]}
                />
              </View>
            </View>
            {rows.length > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Quitar concepto ${i + 1}`}
                onPress={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}
              >
                <Text variant="small" color={t.colors.danger}>
                  Quitar
                </Text>
              </Pressable>
            ) : null}
          </View>
        ))}
        {rows.length < 30 ? (
          <Button
            title="Añadir concepto"
            icon={<Ionicons name="add" size={18} color={t.colors.text} />}
            onPress={() => setRows((r) => [...r, emptyLine()])}
          />
        ) : null}
        <FormError message={errors.lines ?? null} />
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="label">IVA</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {VAT_RATES.map((r) => (
            <Pill key={r} label={`${r} %`} selected={vat === r} onPress={() => setVat(r)} />
          ))}
        </View>
        {vat === 0 ? (
          <TextField
            label="Motivo de la exención de IVA"
            value={exempt}
            onChangeText={setExempt}
            placeholder="Operación exenta según el art. 20 de la Ley del IVA"
            error={errors.vat_exempt_reason}
            hint="Consulta a tu gestoría cuál es tu caso."
          />
        ) : null}
        <Text variant="label">Retención de IRPF</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {IRPF_RATES.map((r) => (
            <Pill
              key={r}
              label={r === 0 ? 'Sin retención' : `${r} %`}
              selected={irpf === r}
              onPress={() => setIrpf(r)}
            />
          ))}
        </View>
        <Text variant="small" muted>
          Si eres autónomo y facturas a una empresa o a otro autónomo, normalmente se aplica 15 % (7
          % los primeros años de actividad).
        </Text>
        <Text variant="label">Vencimiento</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {DUE_OPTIONS.map((o) => (
            <Pill
              key={o.label}
              label={o.label}
              selected={dueDays === o.days}
              onPress={() => setDueDays(o.days)}
            />
          ))}
        </View>
      </Card>

      {deposits.length ? (
        <Card style={{ gap: 8 }}>
          <Text variant="h3">Señales ya pagadas</Text>
          <Text variant="small" muted>
            Marca las que quieres descontar de lo que falta por pagar.
          </Text>
          {deposits.map((d) => {
            const on = depositIds.includes(d.id);
            return (
              <Pressable
                key={d.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() =>
                  setDepositIds((ids) => (on ? ids.filter((x) => x !== d.id) : [...ids, d.id]))
                }
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}
              >
                <Ionicons
                  name={on ? 'checkbox' : 'square-outline'}
                  size={24}
                  color={on ? t.colors.accentText : t.colors.textMuted}
                />
                <Text style={{ flex: 1 }}>
                  {formatEuros(d.amount_cents)} · {d.concept}
                </Text>
              </Pressable>
            );
          })}
        </Card>
      ) : null}

      <Card style={{ gap: 12 }}>
        <TextField
          label="Notas (opcional)"
          value={notes}
          onChangeText={setNotes}
          multiline
          maxLength={1000}
          placeholder="Gracias por tu encargo"
        />
        <View style={{ gap: 4 }} accessibilityLiveRegion="polite">
          <Text muted>Base imponible: {formatEuros(totals.subtotal_cents)}</Text>
          <Text muted>
            IVA {vat} %: {formatEuros(totals.vat_cents)}
          </Text>
          {irpf ? (
            <Text muted>
              IRPF −{irpf} %: −{formatEuros(totals.irpf_cents)}
            </Text>
          ) : null}
          <Text variant="h3">Total: {formatEuros(totals.total_cents)}</Text>
          {depositCents ? (
            <Text variant="bodyStrong">Falta por pagar: {formatEuros(totals.due_cents)}</Text>
          ) : null}
        </View>
        <FormError message={formError} />
        <Button
          title="Emitir factura"
          variant="primary"
          onPress={submit}
          loading={issue.isPending}
        />
      </Card>
    </Screen>
  );
}
