import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Image } from 'expo-image';
import { Stack, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, EmptyState, ErrorState, LoadingState, Pill, Text } from '@/components/ui';
import { useWorks } from '@/api/works';
import { SocialStatusChips } from '@/features/works/SocialStatus';
import { publicImageUrl } from '@/lib/images';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

export default function WorksScreen() {
  const t = useTheme();
  const { business } = useAuth();
  const works = useWorks(business!.id);

  const body = works.isPending ? (
    <LoadingState label="Cargando trabajos…" />
  ) : works.isError ? (
    <ErrorState message={friendlyError(works.error)} onRetry={() => works.refetch()} />
  ) : !works.data.length ? (
    <EmptyState
      icon="images-outline"
      title="Sube tu primer trabajo"
      description="Haz unas fotos, ponle un título y aparecerá en tu web al momento."
    />
  ) : (
    <FlatList
      data={works.data}
      keyExtractor={(w) => w.id}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 120 }}
      refreshControl={
        <RefreshControl
          refreshing={works.isRefetching}
          onRefresh={() => void works.refetch()}
          tintColor={t.colors.accent}
        />
      }
      renderItem={({ item }) => {
        const cover = publicImageUrl(item.images[0]?.storage_path);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Editar ${item.title}`}
            onPress={() => router.push(`/works/${item.id}`)}
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
          >
            <Card style={{ flexDirection: 'row', gap: 14, padding: 12 }}>
              <View
                style={{
                  width: 88,
                  height: 88,
                  borderRadius: 14,
                  overflow: 'hidden',
                  backgroundColor: t.colors.border,
                }}
              >
                {cover ? (
                  <Image
                    source={cover}
                    style={{ flex: 1 }}
                    contentFit="cover"
                    transition={150}
                    accessibilityIgnoresInvertColors
                  />
                ) : null}
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text variant="h3" numberOfLines={2}>
                  {item.title}
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <Pill label={item.published ? 'Publicado' : 'Borrador'} />
                  {item.category ? <Pill label={item.category} /> : null}
                </View>
                <SocialStatusChips posts={item.social} />
              </View>
            </Card>
          </Pressable>
        );
      }}
    />
  );

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Stack.Screen options={{ title: 'Trabajos' }} />
      {body}
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 16 }}>
        <Button title="Subir trabajo" variant="primary" onPress={() => router.push('/works/new')} />
      </View>
    </SafeAreaView>
  );
}
