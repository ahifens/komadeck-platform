import { Linking, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { SocialPostRow } from '@komadeck/shared/types';
import { socialNetworkLabels, socialStatusLabels } from '@komadeck/shared/types';
import { Text } from '@/components/ui';
import { useTheme } from '@/theme';

const icons = {
  instagram: 'logo-instagram',
  facebook: 'logo-facebook',
  linkedin: 'logo-linkedin',
} as const;

/** Estado de la publicación en cada red (lo actualiza Make a través de una Edge Function). */
export function SocialStatusChips({ posts }: { posts: SocialPostRow[] }) {
  const t = useTheme();
  if (!posts.length) return null;
  const color = { pending: t.colors.warning, published: t.colors.success, error: t.colors.danger };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {posts.map((p) => (
        <View
          key={p.id}
          accessible
          accessibilityLabel={`${socialNetworkLabels[p.network]}: ${socialStatusLabels[p.status]}`}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: t.radius.pill,
            borderWidth: 1,
            borderColor: color[p.status],
          }}
        >
          <Ionicons name={icons[p.network]} size={13} color={color[p.status]} />
          <Text variant="small" color={color[p.status]}>
            {socialStatusLabels[p.status]}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function SocialStatusList({ posts }: { posts: SocialPostRow[] }) {
  const t = useTheme();
  const color = { pending: t.colors.warning, published: t.colors.success, error: t.colors.danger };
  return (
    <View style={{ gap: 12 }}>
      {posts.map((p) => (
        <View key={p.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Ionicons name={icons[p.network]} size={22} color={t.colors.text} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyStrong">
              {socialNetworkLabels[p.network]} ·{' '}
              <Text color={color[p.status]}>{socialStatusLabels[p.status]}</Text>
            </Text>
            {p.error ? (
              <Text variant="small" color={t.colors.danger}>
                {p.error}
              </Text>
            ) : null}
            {p.url ? (
              <Text
                variant="small"
                color={t.colors.accentText}
                accessibilityRole="link"
                onPress={() => Linking.openURL(p.url!)}
              >
                Ver publicación
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}
