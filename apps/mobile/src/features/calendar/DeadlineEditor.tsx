import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { deadlineSchema } from '@komadeck/shared/schemas';
import type { DeadlineRow } from '@komadeck/shared/types';
import { UNASSIGNED_HEX } from '@komadeck/shared/types';
import { Button, Card, FormError, Screen, SwitchRow, Text, TextField } from '@/components/ui';
import { useDeleteDeadline, useSaveDeadline } from '@/api/calendar';
import { useClients } from '@/api/clients';
import { useTeam } from '@/api/team';
import { zodFieldErrors, type FieldErrors } from '@/hooks/useZodForm';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';
import { PersonChip } from './components';
import { addDays, isoDate, longDate, people } from './logic';

export function DeadlineEditor({
  initial,
  defaultDate,
}: {
  initial?: DeadlineRow;
  defaultDate?: string;
}) {
  const t = useTheme();
  const { business, session } = useAuth();
  const businessId = business!.id;
  const team = useTeam(businessId);
  const clients = useClients(businessId);
  const save = useSaveDeadline(businessId);
  const del = useDeleteDeadline(businessId);
  const persons = useMemo(() => people(team.data?.members ?? []), [team.data]);
  const today = isoDate(new Date());

  const [form, setForm] = useState({
    title: initial?.title ?? '',
    due_date: initial?.due_date ?? defaultDate ?? today,
    notes: initial?.notes ?? '',
    assignee_id: initial ? initial.assignee_id : (session?.user.id ?? null),
    client_id: initial?.client_id ?? null,
    done: initial?.done ?? false,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function onSave() {
    setFormError(null);
    const parsed = deadlineSchema.safeParse(form);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    try {
      await save.mutateAsync({ id: initial?.id, input: parsed.data });
      router.back();
    } catch (e) {
      setFormError(friendlyError(e));
    }
  }

  function onDelete() {
    Alert.alert('Eliminar plazo', `¿Seguro que quieres eliminar «${initial!.title}»?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () =>
          del.mutate(initial!.id, {
            onSuccess: () => router.back(),
            onError: (e) => setFormError(friendlyError(e)),
          }),
      },
    ]);
  }

  const quick: [string, string][] = [
    ['Hoy', today],
    ['Mañana', addDays(today, 1)],
    ['En una semana', addDays(today, 7)],
  ];
  const dateLabel = longDate(form.due_date);

  return (
    <Screen edges={['bottom']}>
      <TextField
        label="Qué hay que entregar o hacer"
        value={form.title}
        onChangeText={(v) => set('title', v)}
        error={errors.title}
        placeholder="Ej.: Entrega de portada, hornear tazas…"
        maxLength={120}
      />

      <Card style={{ gap: 10 }}>
        <Text variant="label">Fecha límite</Text>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Un día antes"
            onPress={() => set('due_date', addDays(form.due_date, -1))}
            hitSlop={12}
          >
            <Ionicons name="remove-circle-outline" size={28} color={t.colors.text} />
          </Pressable>
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">
            {dateLabel[0]!.toUpperCase() + dateLabel.slice(1)}
            {form.due_date.slice(0, 4) !== today.slice(0, 4)
              ? ` de ${form.due_date.slice(0, 4)}`
              : ''}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Un día después"
            onPress={() => set('due_date', addDays(form.due_date, 1))}
            hitSlop={12}
          >
            <Ionicons name="add-circle-outline" size={28} color={t.colors.text} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {quick.map(([label, d]) => (
            <PersonChip
              key={label}
              label={label}
              selected={form.due_date === d}
              onPress={() => set('due_date', d)}
            />
          ))}
        </View>
        {errors.due_date ? (
          <Text variant="small" color={t.colors.danger}>
            {errors.due_date}
          </Text>
        ) : null}
      </Card>

      <Card style={{ gap: 10 }}>
        <Text variant="label">Quién se encarga</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {persons.map((p) => (
            <PersonChip
              key={p.id}
              label={p.id === session?.user.id ? `${p.name} (tú)` : p.name}
              hex={p.hex}
              selected={form.assignee_id === p.id}
              onPress={() => set('assignee_id', p.id)}
            />
          ))}
          <PersonChip
            label="Sin asignar"
            hex={UNASSIGNED_HEX}
            selected={!form.assignee_id}
            onPress={() => set('assignee_id', null)}
          />
        </View>
      </Card>

      {clients.data?.length ? (
        <Card style={{ gap: 10 }}>
          <Text variant="label">Cliente (opcional)</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            <PersonChip
              label="Ninguno"
              selected={!form.client_id}
              onPress={() => set('client_id', null)}
            />
            {clients.data.map((c) => (
              <PersonChip
                key={c.id}
                label={c.name}
                selected={form.client_id === c.id}
                onPress={() => set('client_id', c.id)}
              />
            ))}
          </ScrollView>
        </Card>
      ) : null}

      <TextField
        label="Notas"
        value={form.notes}
        onChangeText={(v) => set('notes', v)}
        error={errors.notes}
        multiline
        maxLength={1000}
      />

      {initial ? (
        <Card>
          <SwitchRow label="Hecho" value={form.done} onChange={(v) => set('done', v)} />
        </Card>
      ) : null}

      <FormError message={formError} />
      <Button title="Guardar plazo" variant="primary" onPress={onSave} loading={save.isPending} />
      {initial ? (
        <Button
          title="Eliminar plazo"
          variant="danger"
          onPress={onDelete}
          loading={del.isPending}
        />
      ) : null}
    </Screen>
  );
}
