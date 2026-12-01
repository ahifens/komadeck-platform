import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, EmptyState, ErrorState, LoadingState, Pill, Text } from '@/components/ui';
import { useInbox } from '@/api/messages';
import { relativeTime } from '@/features/clients/logic';
import { filterInbox, inboxCounts, initials, type InboxFilter } from '@/features/messages/logic';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

export default function InboxScreen() {
  const t = useTheme();
  const { business } = useAuth();
  const inbox = useInbox(business!.id);
  const [filter, setFilter] = useState<InboxFilter>({ unreadOnly: false, channel: 'all' });
  const items = useMemo(() => filterInbox(inbox.data ?? [], filter), [inbox.data, filter]);
  const counts = useMemo(() => inboxCounts(inbox.data ?? []), [inbox.data]);

  let body;
  if (inbox.isPending) body = <LoadingState label="Cargando mensajes…" />;
  else if (inbox.isError)
    body = <ErrorState message={friendlyError(inbox.error)} onRetry={() => inbox.refetch()} />;
  else if (!inbox.data.length)
    body = (
      <EmptyState
        icon="chatbubbles-outline"
        title="Aún no tienes mensajes"
        description="Cuando alguien te escriba desde el chat o el formulario de tu web, lo verás aquí y te llegará un aviso."
      />
    );
  else
    body = (
      <FlatList
        data={items}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 10 }}
        refreshControl={
          <RefreshControl
            refreshing={inbox.isRefetching}
            onRefresh={() => void inbox.refetch()}
            tintColor={t.colors.accent}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon="checkmark-done-outline"
            title="Nada por aquí"
            description="No hay conversaciones con este filtro."
          />
        }
        renderItem={({ item }) => {
          const unread = item.unread_count > 0;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.client.name}, ${item.channel === 'chat' ? 'chat' : 'correo'}${unread ? `, ${item.unread_count} sin leer` : ''}`}
              onPress={() => router.push(`/messages/${item.id}`)}
            >
              <Card
                style={{
                  flexDirection: 'row',
                  gap: 12,
                  padding: 14,
                  alignItems: 'center',
                  borderColor: unread ? t.colors.accent : t.colors.border,
                }}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: t.colors.text,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text variant="bodyStrong" color={t.colors.background}>
                    {initials(item.client.name)}
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons
                      name={item.channel === 'chat' ? 'chatbubble-outline' : 'mail-outline'}
                      size={14}
                      color={t.colors.textMuted}
                    />
                    <Text
                      variant={unread ? 'bodyStrong' : 'body'}
                      numberOfLines={1}
                      style={{ flex: 1 }}
                    >
                      {item.client.name}
                    </Text>
                    <Text variant="small" muted>
                      {relativeTime(item.last_message_at)}
                    </Text>
                  </View>
                  <Text variant="small" muted={!unread} numberOfLines={2}>
                    {item.last_message_preview ?? (item.subject || 'Sin mensajes')}
                  </Text>
                </View>
                {unread ? (
                  <View
                    style={{
                      minWidth: 24,
                      height: 24,
                      borderRadius: 12,
                      paddingHorizontal: 6,
                      backgroundColor: t.palette.pink,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      variant="small"
                      color={t.palette.ink}
                      style={{ fontFamily: t.fonts.bodySemibold }}
                    >
                      {item.unread_count}
                    </Text>
                  </View>
                ) : null}
              </Card>
            </Pressable>
          );
        }}
      />
    );

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Stack.Screen options={{ title: 'Mensajes' }} />
      {inbox.data?.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 12 }}
        >
          <Pill
            label={`Todos (${counts.all})`}
            selected={!filter.unreadOnly && filter.channel === 'all'}
            onPress={() => setFilter({ unreadOnly: false, channel: 'all' })}
          />
          <Pill
            label={`No leídos (${counts.unread})`}
            selected={filter.unreadOnly}
            onPress={() => setFilter((f) => ({ ...f, unreadOnly: !f.unreadOnly }))}
          />
          <Pill
            label={`Chat (${counts.chat})`}
            selected={filter.channel === 'chat'}
            onPress={() =>
              setFilter((f) => ({ ...f, channel: f.channel === 'chat' ? 'all' : 'chat' }))
            }
          />
          <Pill
            label={`Correo (${counts.email})`}
            selected={filter.channel === 'email'}
            onPress={() =>
              setFilter((f) => ({ ...f, channel: f.channel === 'email' ? 'all' : 'email' }))
            }
          />
        </ScrollView>
      ) : null}
      {body}
    </SafeAreaView>
  );
}
