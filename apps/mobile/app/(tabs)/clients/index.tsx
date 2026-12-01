import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { clientStatusLabels, clientStatusOrder, contactOriginLabels } from '@komadeck/shared/types';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Pill,
  Text,
  TextField,
} from '@/components/ui';
import { useClients } from '@/api/clients';
import {
  countByStatus,
  filterClients,
  relativeTime,
  type ClientFilter,
} from '@/features/clients/logic';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

export default function ClientsScreen() {
  const t = useTheme();
  const { business } = useAuth();
  const clients = useClients(business!.id);
  const [filter, setFilter] = useState<ClientFilter>({ query: '', status: 'all' });
  const visible = useMemo(() => filterClients(clients.data ?? [], filter), [clients.data, filter]);
  const counts = useMemo(() => countByStatus(clients.data ?? []), [clients.data]);

  let body;
  if (clients.isPending) body = <LoadingState label="Cargando clientes…" />;
  else if (clients.isError)
    body = <ErrorState message={friendlyError(clients.error)} onRetry={() => clients.refetch()} />;
  else if (!clients.data.length)
    body = (
      <EmptyState
        icon="people-outline"
        title="Aún no tienes clientes"
        description="Cuando alguien te escriba desde tu web aparecerá aquí. También puedes añadirlos a mano."
      />
    );
  else
    body = (
      <FlatList
        data={visible}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120, gap: 10 }}
        refreshControl={
          <RefreshControl
            refreshing={clients.isRefetching}
            onRefresh={() => void clients.refetch()}
            tintColor={t.colors.accent}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon="search-outline"
            title="Sin resultados"
            description="Prueba con otro nombre o quita el filtro."
          />
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Abrir ficha de ${item.name}`}
            onPress={() => router.push(`/clients/${item.id}`)}
          >
            <Card style={{ gap: 4, padding: 16 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text variant="small" muted>
                  {relativeTime(item.last_contact_at ?? item.created_at)}
                </Text>
              </View>
              <Text variant="small" muted numberOfLines={1}>
                {[item.email, item.phone].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                <Pill label={clientStatusLabels[item.status]} />
                <Pill label={contactOriginLabels[item.origin]} />
              </View>
            </Card>
          </Pressable>
        )}
      />
    );

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Stack.Screen options={{ title: 'Clientes' }} />
      {clients.data?.length ? (
        <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 10 }}>
          <TextField
            label="Buscar"
            value={filter.query}
            onChangeText={(query) => setFilter((f) => ({ ...f, query }))}
            placeholder="Nombre, email o teléfono"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
          >
            <Pill
              label={`Todos (${counts.all})`}
              selected={filter.status === 'all'}
              onPress={() => setFilter((f) => ({ ...f, status: 'all' }))}
            />
            {clientStatusOrder.map((s) => (
              <Pill
                key={s}
                label={`${clientStatusLabels[s]} (${counts[s]})`}
                selected={filter.status === s}
                onPress={() => setFilter((f) => ({ ...f, status: s }))}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
      {body}
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 16 }}>
        <Button
          title="Añadir cliente"
          variant="primary"
          onPress={() => router.push('/clients/new')}
        />
      </View>
    </SafeAreaView>
  );
}
