import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { memberColorHex, memberColors } from '@komadeck/shared/types';
import { Card, ErrorState, LoadingState, Screen, Text } from '@/components/ui';
import { useSetMemberColor } from '@/api/calendar';
import { useTeam } from '@/api/team';
import { Dot } from '@/features/calendar/components';
import { people } from '@/features/calendar/logic';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

export default function TeamColorsScreen() {
  const t = useTheme();
  const { business, session, isManager } = useAuth();
  const team = useTeam(business!.id);
  const setColor = useSetMemberColor(business!.id);

  if (team.isPending) return <LoadingState label="Cargando equipo…" />;
  if (team.isError)
    return <ErrorState message={friendlyError(team.error)} onRetry={() => team.refetch()} />;

  const members = team.data.members;
  const names = people(members);
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Colores del equipo' }} />
      <Text muted>
        Cada persona tiene un color en el calendario para ver de un vistazo quién se encarga de cada
        plazo. {isManager ? 'Puedes cambiar el de cualquiera.' : 'Puedes cambiar el tuyo.'}
      </Text>
      {setColor.isError ? (
        <Text color={t.colors.danger}>{friendlyError(setColor.error)}</Text>
      ) : null}
      {members.map((m, i) => {
        const editable = isManager || m.user_id === session?.user.id;
        const name = names[i]!.name;
        return (
          <Card key={m.user_id} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Dot hex={memberColorHex(m.color)} size={14} />
              <Text variant="bodyStrong">
                {name}
                {m.user_id === session?.user.id ? ' (tú)' : ''}
              </Text>
            </View>
            {editable ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {memberColors.map((c) => {
                  const selected = m.color === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${c.label} para ${name}`}
                      onPress={() => setColor.mutate({ userId: m.user_id, color: c.id })}
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        backgroundColor: c.hex,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: selected ? 3 : 0,
                        borderColor: t.colors.borderStrong,
                      }}
                    >
                      {selected ? <Ionicons name="checkmark" size={20} color="#FFFFFF" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text variant="small" muted>
                Solo esta persona o un administrador pueden cambiarlo.
              </Text>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
