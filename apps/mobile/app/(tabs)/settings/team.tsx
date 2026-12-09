import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Stack } from 'expo-router';
import { inviteSchema } from '@komadeck/shared/schemas';
import {
  businessRoleDescriptions,
  businessRoleLabels,
  type BusinessRole,
} from '@komadeck/shared/types';
import {
  Button,
  Card,
  ErrorState,
  FormError,
  LoadingState,
  Pill,
  Screen,
  Text,
  TextField,
} from '@/components/ui';
import {
  useInvite,
  useLeaveBusiness,
  useRemoveMember,
  useRevokeInvitation,
  useSetRole,
  useTeam,
} from '@/api/team';
import {
  inviteCostWarning,
  invitableRoles,
  memberActions,
  usageSummary,
  expelDone,
  expelWarning,
} from '@/features/team/logic';
import { relativeTime } from '@/features/clients/logic';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { AdminGate } from '@/features/admin/AdminGate';
import { useTheme } from '@/theme';

function TeamScreenContent() {
  const t = useTheme();
  const { business, session, role, isManager } = useAuth();
  const businessId = business!.id;
  const team = useTeam(businessId);
  const invite = useInvite(businessId);
  const revoke = useRevokeInvitation(businessId);
  const remove = useRemoveMember(businessId);
  const setRole = useSetRole(businessId);
  const leave = useLeaveBusiness();

  const roles = invitableRoles(role);
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'member'>('member');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  if (team.isPending) return <LoadingState label="Cargando equipo…" />;
  if (team.isError)
    return (
      <Screen scroll={false}>
        <ErrorState message={friendlyError(team.error)} onRetry={() => team.refetch()} />
      </Screen>
    );

  const { members, invitations, usage } = team.data;
  const summary = usage ? usageSummary(usage) : null;
  const warning = usage ? inviteCostWarning(usage) : null;
  const myId = session?.user.id;

  async function doInvite() {
    setMessage(null);
    const parsed = inviteSchema.safeParse({ email, role: inviteRole });
    if (!parsed.success) return setEmailError(parsed.error.issues[0]?.message);
    const send = async () => {
      try {
        const r = await invite.mutateAsync(parsed.data);
        setEmail('');
        setMessage({
          ok: true,
          text:
            r.delivery === 'sent'
              ? `Invitación enviada a ${parsed.data.email}.`
              : r.delivery === 'simulated'
                ? `Invitación creada. (Modo simulado: no se ha enviado email.) Dile a la persona que se registre en la app con ${parsed.data.email}.`
                : `Invitación creada, pero el email no salió: ${r.error ?? ''} Dile que se registre en la app con ${parsed.data.email}.`,
        });
      } catch (e) {
        setMessage({ ok: false, text: friendlyError(e) });
      }
    };
    if (warning) {
      Alert.alert('Miembro con coste extra', warning, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Invitar igualmente', onPress: () => void send() },
      ]);
    } else {
      await send();
    }
  }

  function openMember(m: (typeof members)[number]) {
    const actions = memberActions(role ?? 'member', m.role, m.user_id === myId);
    const name = m.full_name || m.email || 'esta persona';
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (actions.canChangeRole) {
      const next: BusinessRole = m.role === 'admin' ? 'member' : 'admin';
      buttons.push({
        text: `Hacer ${businessRoleLabels[next].toLowerCase()}`,
        onPress: () =>
          setRole.mutate(
            { userId: m.user_id, role: next },
            { onError: (e) => setMessage({ ok: false, text: friendlyError(e) }) },
          ),
      });
    }
    if (actions.canRemove) {
      buttons.push({
        text: 'Expulsar del equipo',
        style: 'destructive',
        onPress: () => confirmExpel(m),
      });
    }
    if (actions.canLeave) {
      buttons.push({ text: 'Salir del equipo', style: 'destructive', onPress: confirmLeave });
    }
    if (!buttons.length) return;
    Alert.alert(name, businessRoleLabels[m.role], [
      ...buttons,
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }

  function confirmExpel(m: (typeof members)[number]) {
    const name = m.full_name || m.email || 'esta persona';
    Alert.alert(`¿Expulsar a ${name}?`, expelWarning(name, business!.name), [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Expulsar',
        style: 'destructive',
        onPress: () =>
          remove.mutate(m.user_id, {
            onSuccess: (freed) => setMessage({ ok: true, text: expelDone(name, freed) }),
            onError: (e) => setMessage({ ok: false, text: friendlyError(e) }),
          }),
      },
    ]);
  }

  function confirmLeave() {
    Alert.alert('Salir del equipo', `Dejarás de ver los datos de ${business!.name}.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Salir',
        style: 'destructive',
        onPress: () =>
          leave.mutate(undefined, {
            onError: (e) => setMessage({ ok: false, text: friendlyError(e) }),
          }),
      },
    ]);
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Equipo' }} />

      {summary ? (
        <Card
          style={{
            gap: 4,
            borderColor: usage!.extra_members > 0 ? t.colors.warning : t.colors.border,
          }}
        >
          <Text variant="h3">{summary.title}</Text>
          <Text variant="small" muted>
            {summary.detail}
          </Text>
          <Text variant="bodyStrong">{summary.total}</Text>
        </Card>
      ) : null}

      <Card style={{ gap: 4, padding: 0 }}>
        {members.map((m, i) => {
          const actions = memberActions(role ?? 'member', m.role, m.user_id === myId);
          const actionable = actions.canRemove || actions.canChangeRole || actions.canLeave;
          return (
            <View
              key={m.user_id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 14,
                borderTopWidth: i ? 1 : 0,
                borderColor: t.colors.border,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">
                  {m.full_name || m.email}
                  {m.user_id === myId ? ' (tú)' : ''}
                </Text>
                {m.full_name ? (
                  <Text variant="small" muted>
                    {m.email}
                  </Text>
                ) : null}
              </View>
              <Pill label={businessRoleLabels[m.role]} />
              {actions.canRemove ? (
                <Button
                  title="Expulsar"
                  variant="ghost"
                  accessibilityLabel={`Expulsar a ${m.full_name || m.email}`}
                  onPress={() => confirmExpel(m)}
                  loading={remove.isPending && remove.variables === m.user_id}
                />
              ) : null}
              {actionable ? (
                <Button
                  title="···"
                  variant="ghost"
                  accessibilityLabel={`Opciones de ${m.full_name || m.email}`}
                  onPress={() => openMember(m)}
                />
              ) : null}
            </View>
          );
        })}
      </Card>

      {isManager ? (
        <Card style={{ gap: 12 }}>
          <Text variant="h3">Invitar a alguien</Text>
          <Text variant="small" muted>
            Recibirá un email. Tiene que registrarse en la app con este mismo email y pulsar
            «Unirme».
          </Text>
          <TextField
            label="Email"
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setEmailError(undefined);
            }}
            error={emailError}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          {roles.length > 1 ? (
            <View style={{ gap: 8 }}>
              <Text variant="label">Rol</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {roles.map((r) => (
                  <Pill
                    key={r}
                    label={businessRoleLabels[r]}
                    selected={inviteRole === r}
                    onPress={() => setInviteRole(r)}
                  />
                ))}
              </View>
              <Text variant="small" muted>
                {businessRoleDescriptions[inviteRole]}
              </Text>
            </View>
          ) : null}
          {warning ? (
            <Text variant="small" color={t.colors.warning}>
              {warning}
            </Text>
          ) : null}
          {message ? (
            <Text
              variant="small"
              color={message.ok ? t.colors.success : t.colors.danger}
              accessibilityLiveRegion="polite"
            >
              {message.text}
            </Text>
          ) : null}
          <Button title="Invitar" variant="primary" onPress={doInvite} loading={invite.isPending} />
        </Card>
      ) : (
        <>
          <FormError message={message && !message.ok ? message.text : null} />
          <Text variant="small" muted>
            Eres {businessRoleLabels[role ?? 'member'].toLowerCase()}: solo el dueño o un
            administrador pueden invitar.
          </Text>
        </>
      )}

      {isManager && invitations.length ? (
        <Card style={{ gap: 10 }}>
          <Text variant="h3">Invitaciones pendientes</Text>
          {invitations.map((inv) => (
            <View key={inv.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text>{inv.email}</Text>
                <Text variant="small" muted>
                  {businessRoleLabels[inv.role]} · enviada {relativeTime(inv.created_at)}
                </Text>
              </View>
              <Button title="Cancelar" variant="ghost" onPress={() => revoke.mutate(inv.id)} />
            </View>
          ))}
        </Card>
      ) : null}

      {role && role !== 'owner' ? (
        <Button title="Salir del equipo" variant="danger" onPress={confirmLeave} />
      ) : null}
    </Screen>
  );
}

/** Panel de administración: hace falta el PIN (dueño y administradores). */
export default function TeamScreen() {
  return (
    <AdminGate title="Equipo">
      <TeamScreenContent />
    </AdminGate>
  );
}
