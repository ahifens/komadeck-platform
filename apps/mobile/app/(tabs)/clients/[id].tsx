import { useEffect, useState } from 'react';
import { Alert, Linking, Modal, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { clientBillingSchema, clientSchema } from '@komadeck/shared/schemas';
import {
  channelLabels,
  clientStatusLabels,
  clientStatusOrder,
  contactOriginLabels,
} from '@komadeck/shared/types';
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
import { useBilling } from '@/api/billing';
import { useClient, useDeleteClient, useLinkWork, useUpdateClient } from '@/api/clients';
import { ClientBillingActions, DepositItem, InvoiceItem } from '@/features/billing/components';
import { useWorks } from '@/api/works';
import { relativeTime } from '@/features/clients/logic';
import { zodFieldErrors, type FieldErrors } from '@/hooks/useZodForm';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

export default function ClientDetailScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { business } = useAuth();
  const detail = useClient(id);
  const update = useUpdateClient(business!.id);
  const remove = useDeleteClient(business!.id);
  const link = useLinkWork(business!.id);
  const works = useWorks(business!.id);
  const billing = useBilling(business!.id, id);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    notes: '',
    tax_id: '',
    billing_address: '',
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [picker, setPicker] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const client = detail.data?.client;
  useEffect(() => {
    if (client)
      setForm({
        name: client.name,
        email: client.email ?? '',
        phone: client.phone ?? '',
        notes: client.notes ?? '',
        tax_id: client.tax_id ?? '',
        billing_address: client.billing_address ?? '',
      });
  }, [client]);

  if (detail.isPending) return <LoadingState />;
  if (detail.isError || !client)
    return (
      <Screen scroll={false}>
        <ErrorState message={friendlyError(detail.error)} onRetry={() => detail.refetch()} />
      </Screen>
    );

  const dirty =
    form.name !== client.name ||
    form.email !== (client.email ?? '') ||
    form.phone !== (client.phone ?? '') ||
    form.notes !== (client.notes ?? '') ||
    form.tax_id !== (client.tax_id ?? '') ||
    form.billing_address !== (client.billing_address ?? '');

  async function saveData() {
    setFormError(null);
    const parsed = clientSchema.safeParse({ ...form, status: client!.status });
    const fiscal = clientBillingSchema.safeParse({
      tax_id: form.tax_id,
      billing_address: form.billing_address,
    });
    if (!parsed.success || !fiscal.success)
      return setErrors({
        ...(parsed.success ? {} : zodFieldErrors(parsed.error)),
        ...(fiscal.success ? {} : zodFieldErrors(fiscal.error)),
      });
    setErrors({});
    try {
      await update.mutateAsync({
        id,
        patch: {
          name: parsed.data.name,
          email: parsed.data.email ?? null,
          phone: parsed.data.phone ?? null,
          notes: parsed.data.notes || null,
          tax_id: fiscal.data.tax_id ?? null,
          billing_address: fiscal.data.billing_address ?? null,
        },
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setFormError(friendlyError(e));
    }
  }

  function confirmDelete() {
    Alert.alert('Borrar cliente', `Se borrarán ${client!.name} y todas sus conversaciones.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          try {
            await remove.mutateAsync(id);
            router.back();
          } catch (e) {
            const fk = (e as { code?: string }).code === '23503';
            Alert.alert(
              'No se puede borrar',
              fk
                ? 'Este cliente tiene facturas o señales. Las facturas deben conservarse, así que no se puede borrar.'
                : friendlyError(e),
            );
          }
        },
      },
    ]);
  }

  const linkedIds = new Set(detail.data.works.map((w) => w.id));

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: client.name }} />

      <Card style={{ gap: 10 }}>
        <Text variant="h3">Estado</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {clientStatusOrder.map((s) => (
            <Pill
              key={s}
              label={clientStatusLabels[s]}
              selected={client.status === s}
              onPress={() => update.mutate({ id, patch: { status: s } })}
            />
          ))}
        </View>
        <Text variant="small" muted>
          Origen: {contactOriginLabels[client.origin]} · Alta {relativeTime(client.created_at)}
        </Text>
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {client.email ? (
          <Button
            style={{ flex: 1 }}
            title="Email"
            icon={<Ionicons name="mail-outline" size={18} color={t.colors.text} />}
            onPress={() => Linking.openURL(`mailto:${client.email}`)}
          />
        ) : null}
        {client.phone ? (
          <Button
            style={{ flex: 1 }}
            title="Llamar"
            icon={<Ionicons name="call-outline" size={18} color={t.colors.text} />}
            onPress={() => Linking.openURL(`tel:${client.phone!.replace(/\s/g, '')}`)}
          />
        ) : null}
      </View>

      <Card style={{ gap: 12 }}>
        <Text variant="h3">Datos</Text>
        <TextField
          label="Nombre"
          value={form.name}
          onChangeText={(v) => setForm((f) => ({ ...f, name: v }))}
          error={errors.name}
        />
        <TextField
          label="Email"
          value={form.email}
          onChangeText={(v) => setForm((f) => ({ ...f, email: v }))}
          error={errors.email}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextField
          label="Teléfono"
          value={form.phone}
          onChangeText={(v) => setForm((f) => ({ ...f, phone: v }))}
          error={errors.phone}
          keyboardType="phone-pad"
        />
        <TextField
          label="Notas"
          value={form.notes}
          onChangeText={(v) => setForm((f) => ({ ...f, notes: v }))}
          multiline
          placeholder="Presupuestos, medidas, preferencias…"
        />
        <TextField
          label="NIF (para facturas, opcional)"
          value={form.tax_id}
          onChangeText={(v) => setForm((f) => ({ ...f, tax_id: v }))}
          error={errors.tax_id}
          autoCapitalize="characters"
        />
        <TextField
          label="Dirección de facturación (opcional)"
          value={form.billing_address}
          onChangeText={(v) => setForm((f) => ({ ...f, billing_address: v }))}
          error={errors.billing_address}
        />
        <FormError message={formError} />
        <Button
          title={saved ? 'Guardado ✓' : 'Guardar cambios'}
          variant="primary"
          onPress={saveData}
          disabled={!dirty && !saved}
          loading={update.isPending}
        />
      </Card>

      <Card style={{ gap: 8 }}>
        <Text variant="h3">Cobros</Text>
        <ClientBillingActions clientId={id} />
        {billing.isPending ? <Text muted>Cargando cobros…</Text> : null}
        {billing.isError ? (
          <Text muted>
            No se han podido cargar los cobros.{' '}
            <Text color={t.colors.accentText} onPress={() => billing.refetch()}>
              Reintentar
            </Text>
          </Text>
        ) : null}
        {billing.data &&
        billing.data.deposits.length === 0 &&
        billing.data.invoices.length === 0 ? (
          <Text muted>Sin señales ni facturas todavía.</Text>
        ) : null}
        {billing.data?.deposits.map((d) => (
          <DepositItem key={d.id} deposit={d} businessId={business!.id} />
        ))}
        {billing.data?.invoices.map((i) => (
          <InvoiceItem key={i.id} invoice={i} />
        ))}
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="h3">Conversaciones</Text>
        {detail.data.conversations.length === 0 ? (
          <Text muted>Todavía no habéis hablado por chat ni por correo.</Text>
        ) : (
          detail.data.conversations.map((c) => (
            <View key={c.id} style={{ gap: 6 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: expanded === c.id }}
                onPress={() => setExpanded((e) => (e === c.id ? null : c.id))}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}
              >
                <Ionicons
                  name={c.channel === 'chat' ? 'chatbubble-outline' : 'mail-outline'}
                  size={18}
                  color={t.colors.text}
                />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">
                    {channelLabels[c.channel]}
                    {c.subject ? ` · ${c.subject}` : ''}
                  </Text>
                  <Text variant="small" muted numberOfLines={1}>
                    {relativeTime(c.last_message_at)} · {c.last_message_preview}
                  </Text>
                </View>
                {c.unread_count > 0 ? <Pill label={`${c.unread_count} nuevos`} /> : null}
                <Ionicons
                  name={expanded === c.id ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={t.colors.textMuted}
                />
              </Pressable>
              {expanded === c.id ? (
                <Button
                  title="Abrir conversación"
                  onPress={() => router.push(`/messages/${c.id}`)}
                />
              ) : null}
              {expanded === c.id
                ? c.messages.map((m) => (
                    <View
                      key={m.id}
                      style={{
                        alignSelf: m.author === 'business' ? 'flex-end' : 'flex-start',
                        maxWidth: '85%',
                        backgroundColor:
                          m.author === 'business' ? t.colors.text : t.colors.background,
                        borderRadius: 16,
                        padding: 10,
                      }}
                    >
                      <Text
                        variant="small"
                        color={m.author === 'business' ? t.colors.background : t.colors.text}
                      >
                        {m.body}
                      </Text>
                      <Text
                        variant="small"
                        color={m.author === 'business' ? t.colors.border : t.colors.textMuted}
                        style={{ fontSize: 11 }}
                      >
                        {relativeTime(m.created_at)}
                      </Text>
                    </View>
                  ))
                : null}
            </View>
          ))
        )}
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="h3">Trabajos relacionados</Text>
        {detail.data.works.length === 0 ? <Text muted>Ningún trabajo vinculado.</Text> : null}
        {detail.data.works.map((w) => (
          <View key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
              accessibilityRole="link"
              onPress={() => router.push(`/works/${w.id}`)}
            >
              <Text variant="bodyStrong">{w.title}</Text>
              {w.category ? (
                <Text variant="small" muted>
                  {w.category}
                </Text>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Desvincular ${w.title}`}
              hitSlop={8}
              onPress={() => link.mutate({ clientId: id, workId: w.id, linked: false })}
            >
              <Ionicons name="close-circle-outline" size={22} color={t.colors.textMuted} />
            </Pressable>
          </View>
        ))}
        <Button
          title="Vincular trabajo"
          onPress={() => setPicker(true)}
          disabled={!works.data?.length}
        />
      </Card>

      <Button title="Borrar cliente" variant="danger" onPress={confirmDelete} />

      <Modal
        visible={picker}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPicker(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: t.colors.background }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: 20,
            }}
          >
            <Text variant="h2">Vincular trabajo</Text>
            <Button title="Listo" variant="ghost" onPress={() => setPicker(false)} />
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: 40 }}>
            {(works.data ?? []).length === 0 ? <EmptyState title="Aún no tienes trabajos" /> : null}
            {(works.data ?? []).map((w) => {
              const on = linkedIds.has(w.id);
              return (
                <Pressable
                  key={w.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => link.mutate({ clientId: id, workId: w.id, linked: !on })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}
                >
                  <Ionicons
                    name={on ? 'checkbox' : 'square-outline'}
                    size={24}
                    color={on ? t.colors.accentText : t.colors.textMuted}
                  />
                  <Text style={{ flex: 1 }}>{w.title}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </Screen>
  );
}
