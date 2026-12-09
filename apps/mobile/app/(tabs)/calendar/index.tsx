import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { UNASSIGNED_HEX } from '@komadeck/shared/types';
import { Button, Card, ErrorState, LoadingState, Text } from '@/components/ui';
import { useDeadlines, useToggleDeadline } from '@/api/calendar';
import { useTeam } from '@/api/team';
import { DeadlineItem, Dot, PersonChip } from '@/features/calendar/components';
import {
  WEEKDAYS,
  addDays,
  filterByPerson,
  gridRange,
  groupByDate,
  isoDate,
  longDate,
  monthGrid,
  monthLabel,
  people,
  personOf,
  upcoming,
  type PersonFilter,
} from '@/features/calendar/logic';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

export default function CalendarScreen() {
  const t = useTheme();
  const { business } = useAuth();
  const businessId = business!.id;
  const today = isoDate(new Date());
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selected, setSelected] = useState(today);
  const [person, setPerson] = useState<PersonFilter>('all');

  const range = gridRange(cursor.year, cursor.month);
  const month = useDeadlines(businessId, range.from, range.to);
  // «Lo próximo»: atrasados de los últimos 60 días y lo que vence en 14.
  const soon = useDeadlines(businessId, addDays(today, -60), addDays(today, 14));
  const team = useTeam(businessId);
  const toggle = useToggleDeadline(businessId);

  const persons = useMemo(() => people(team.data?.members ?? []), [team.data]);
  const byDay = useMemo(
    () => groupByDate(filterByPerson(month.data ?? [], person)),
    [month.data, person],
  );
  const next = useMemo(
    () => upcoming(filterByPerson(soon.data ?? [], person), today),
    [soon.data, person, today],
  );
  const weeks = monthGrid(cursor.year, cursor.month);
  const dayList = byDay.get(selected) ?? [];
  const isStudio = persons.length > 1;

  function moveMonth(delta: number) {
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  const item = (d: (typeof dayList)[number], showDate = false) => (
    <DeadlineItem
      key={d.id}
      item={d}
      persons={persons}
      today={today}
      showDate={showDate}
      onPress={() => router.push(`/calendar/${d.id}`)}
      onToggle={() => toggle.mutate({ id: d.id, done: !d.done })}
    />
  );

  let body;
  if (month.isPending || team.isPending) body = <LoadingState label="Cargando calendario…" />;
  else if (month.isError)
    body = <ErrorState message={friendlyError(month.error)} onRetry={() => month.refetch()} />;
  else
    body = (
      <>
        <Card style={{ gap: 10, padding: 12 }}>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes anterior"
              onPress={() => moveMonth(-1)}
              hitSlop={12}
            >
              <Ionicons name="chevron-back" size={24} color={t.colors.text} />
            </Pressable>
            <Text variant="h3" accessibilityRole="header">
              {monthLabel(cursor.year, cursor.month)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes siguiente"
              onPress={() => moveMonth(1)}
              hitSlop={12}
            >
              <Ionicons name="chevron-forward" size={24} color={t.colors.text} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {WEEKDAYS.map((w) => (
              <Text key={w} variant="small" muted style={{ flex: 1, textAlign: 'center' }}>
                {w}
              </Text>
            ))}
          </View>
          {weeks.map((week) => (
            <View key={week[0]!.date} style={{ flexDirection: 'row' }}>
              {week.map((day) => {
                const list = byDay.get(day.date) ?? [];
                const isSel = day.date === selected;
                const isToday = day.date === today;
                const n = Number(day.date.slice(8));
                return (
                  <Pressable
                    key={day.date}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSel }}
                    accessibilityLabel={`${longDate(day.date)}${isToday ? ', hoy' : ''}: ${
                      list.length
                        ? `${list.length} plazo${list.length > 1 ? 's' : ''}`
                        : 'sin plazos'
                    }`}
                    onPress={() => setSelected(day.date)}
                    style={{
                      flex: 1,
                      aspectRatio: 1,
                      margin: 1,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 3,
                      borderWidth: isSel ? 2 : isToday ? 1.5 : 0,
                      borderColor: isSel ? t.colors.borderStrong : t.colors.accentText,
                      opacity: day.inMonth ? 1 : 0.4,
                    }}
                  >
                    <Text
                      variant="small"
                      style={
                        isToday
                          ? { fontFamily: t.fonts.bodySemibold, color: t.colors.accentText }
                          : undefined
                      }
                    >
                      {n}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 2, height: 6 }}>
                      {list.slice(0, 3).map((d) => (
                        <Dot
                          key={d.id}
                          size={6}
                          hex={personOf(persons, d.assignee_id)?.hex ?? UNASSIGNED_HEX}
                        />
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Card>

        <View style={{ gap: 10 }}>
          <Text variant="h3">
            {longDate(selected)[0]!.toUpperCase() + longDate(selected).slice(1)}
          </Text>
          {dayList.length ? (
            dayList.map((d) => item(d))
          ) : (
            <Text muted>No hay plazos este día.</Text>
          )}
        </View>

        <View style={{ gap: 10 }}>
          <Text variant="h3">Lo próximo</Text>
          {next.length ? (
            next.map((d) => item(d, true))
          ) : (
            <Text muted>Nada pendiente en las próximas dos semanas.</Text>
          )}
        </View>
      </>
    );

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Stack.Screen options={{ title: 'Calendario' }} />
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 120, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={month.isRefetching}
            onRefresh={() => void Promise.all([month.refetch(), soon.refetch(), team.refetch()])}
            tintColor={t.colors.accent}
          />
        }
      >
        <Button
          title="Nuevo plazo"
          variant="primary"
          onPress={() => router.push({ pathname: '/calendar/new', params: { date: selected } })}
        />
        {isStudio ? (
          <View style={{ gap: 8 }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              <PersonChip
                label="Todo el equipo"
                selected={person === 'all'}
                onPress={() => setPerson('all')}
              />
              {persons.map((p) => (
                <PersonChip
                  key={p.id}
                  label={p.name}
                  hex={p.hex}
                  selected={person === p.id}
                  onPress={() => setPerson(p.id)}
                />
              ))}
              <PersonChip
                label="Sin asignar"
                hex={UNASSIGNED_HEX}
                selected={person === 'none'}
                onPress={() => setPerson('none')}
              />
            </ScrollView>
            <Text
              variant="small"
              color={t.colors.accentText}
              accessibilityRole="link"
              onPress={() => router.push('/calendar/colors')}
            >
              Cambiar los colores del equipo
            </Text>
          </View>
        ) : null}
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}
