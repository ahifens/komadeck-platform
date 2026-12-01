import { Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, ErrorState, Logo, Pill, Text } from '@/components/ui';
import { useDashboard } from '@/api/dashboard';
import { env } from '@/lib/env';
import { friendlyError } from '@/lib/errors';
import { publicImageUrl } from '@/lib/images';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

export default function HomeScreen() {
  const t = useTheme();
  const { business, session } = useAuth();
  const dash = useDashboard(business!.id);
  const firstName = String(session?.user.user_metadata?.full_name ?? '').split(' ')[0];
  const publicUrl = `${env.webUrl.replace(/\/$/, '')}/${business!.slug}`;

  const stat = (label: string, value: number | undefined, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value ?? 'cargando'}`}
      onPress={onPress}
      style={{ flex: 1 }}
    >
      <Card style={{ gap: 4 }}>
        <Text variant="small" muted>
          {label}
        </Text>
        <Text variant="h1" color={value ? t.colors.accentText : t.colors.text}>
          {dash.isPending ? '…' : (value ?? 0)}
        </Text>
      </Card>
    </Pressable>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.colors.background }}>
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={dash.isRefetching}
            onRefresh={() => void dash.refetch()}
            tintColor={t.colors.accent}
          />
        }
      >
        <Logo size={32} />
        <Text variant="h1">Hola{firstName ? `, ${firstName}` : ''} 👋</Text>

        {business!.is_demo ? (
          <Card style={{ borderColor: t.colors.warning }}>
            <Text variant="small" color={t.colors.warning}>
              Estás usando un negocio de demostración. Los datos son ficticios.
            </Text>
          </Card>
        ) : null}

        {dash.isError ? (
          <ErrorState message={friendlyError(dash.error)} onRetry={() => dash.refetch()} />
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {stat('Mensajes sin leer', dash.data?.unreadMessages, () => router.push('/messages'))}
              {stat('Clientes nuevos', dash.data?.newClients, () => router.push('/clients'))}
            </View>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text variant="h3">Últimos trabajos</Text>
              <Button title="Ver todos" variant="ghost" onPress={() => router.push('/works')} />
            </View>
            {dash.data?.latestWorks.length === 0 ? (
              <Card style={{ gap: 10 }}>
                <Text>Todavía no has subido ningún trabajo.</Text>
                <Button title="Subir mi primer trabajo" onPress={() => router.push('/works/new')} />
              </Card>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 12 }}
              >
                {(dash.data?.latestWorks ?? []).map((w) => {
                  const cover = publicImageUrl(w.cover);
                  return (
                    <Pressable
                      key={w.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Editar ${w.title}`}
                      onPress={() => router.push(`/works/${w.id}`)}
                      style={{ width: 160, gap: 6 }}
                    >
                      <View
                        style={{
                          width: 160,
                          height: 120,
                          borderRadius: t.radius.card,
                          overflow: 'hidden',
                          backgroundColor: t.colors.border,
                        }}
                      >
                        {cover ? (
                          <Image source={cover} style={{ flex: 1 }} contentFit="cover" />
                        ) : null}
                      </View>
                      <Text variant="label" numberOfLines={1}>
                        {w.title}
                      </Text>
                      {!w.published ? <Pill label="Borrador" /> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </>
        )}

        <Card style={{ gap: 6 }}>
          <Text variant="h3">{business!.name}</Text>
          <Text
            color={t.colors.accentText}
            accessibilityRole="link"
            onPress={() => Linking.openURL(publicUrl)}
          >
            {publicUrl.replace(/^https?:\/\//, '')}
          </Text>
        </Card>

        <Button title="Subir trabajo" variant="primary" onPress={() => router.push('/works/new')} />
      </ScrollView>
    </SafeAreaView>
  );
}
