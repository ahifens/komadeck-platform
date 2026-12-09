import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  BusinessInvitationRow,
  BusinessMemberRow,
  BusinessRole,
  MyInvitation,
  TeamUsage,
} from '@komadeck/shared/types';
import { supabase } from '@/lib/supabase';
import { invokeFunction } from '@/lib/functions';
import { useAuth } from '@/providers/AuthProvider';

const keys = {
  team: (businessId: string) => ['team', businessId] as const,
  myInvitations: ['my-invitations'] as const,
};

export type TeamData = {
  members: BusinessMemberRow[];
  invitations: BusinessInvitationRow[];
  usage: TeamUsage | null;
};

export function useTeam(businessId: string) {
  const { isManager } = useAuth();
  return useQuery({
    queryKey: keys.team(businessId),
    queryFn: async (): Promise<TeamData> => {
      const [members, invitations, usage] = await Promise.all([
        supabase
          .from('business_members')
          .select('*')
          .eq('business_id', businessId)
          .order('created_at'),
        isManager
          ? supabase
              .from('business_invitations')
              .select('*')
              .eq('business_id', businessId)
              .is('accepted_at', null)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] as BusinessInvitationRow[], error: null }),
        supabase.rpc('team_usage'),
      ]);
      if (members.error) throw members.error;
      if (invitations.error) throw invitations.error;
      if (usage.error) throw usage.error;
      return {
        members: members.data,
        invitations: invitations.data ?? [],
        usage: usage.data?.[0] ?? null,
      };
    },
  });
}

function useRefreshTeam(businessId: string) {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: keys.team(businessId) });
}

export type InviteResult = { delivery: 'sent' | 'simulated' | 'failed'; error?: string };

/** Crea la invitación y envía el email (si falla el email, la invitación sigue valiendo). */
export function useInvite(businessId: string) {
  const refresh = useRefreshTeam(businessId);
  return useMutation({
    mutationFn: async ({
      email,
      role,
    }: {
      email: string;
      role: 'admin' | 'member';
    }): Promise<InviteResult> => {
      const { data, error } = await supabase.rpc('invite_member', { p_email: email, p_role: role });
      if (error) throw error;
      try {
        return await invokeFunction<InviteResult>('team-invite', { invitationId: data.id });
      } catch (e) {
        return { delivery: 'failed', error: (e as Error).message };
      }
    },
    onSuccess: refresh,
  });
}

export function useRevokeInvitation(businessId: string) {
  const refresh = useRefreshTeam(businessId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('business_invitations').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}

export function useRemoveMember(businessId: string) {
  const refresh = useRefreshTeam(businessId);
  const qc = useQueryClient();
  return useMutation({
    /** Expulsa a la persona y devuelve cuántos plazos suyos han quedado sin asignar. */
    mutationFn: async (userId: string): Promise<number> => {
      const { data, error } = await supabase.rpc('remove_member', { p_user_id: userId });
      if (error) throw error;
      return data ?? 0;
    },
    onSuccess: () => {
      refresh();
      // Sus plazos pendientes pasan a «Sin asignar»: refresca el calendario.
      void qc.invalidateQueries({ queryKey: ['deadlines', businessId] });
    },
  });
}

export function useSetRole(businessId: string) {
  const refresh = useRefreshTeam(businessId);
  return useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: BusinessRole }) => {
      const { error } = await supabase.rpc('set_member_role', { p_user_id: userId, p_role: role });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}

export function useLeaveBusiness() {
  const { refreshBusiness } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('leave_business');
      if (error) throw error;
    },
    onSuccess: async () => {
      qc.clear();
      await refreshBusiness();
    },
  });
}

/** Invitaciones pendientes para el email de esta cuenta (en el alta). */
export function useMyInvitations(enabled: boolean) {
  return useQuery({
    queryKey: keys.myInvitations,
    enabled,
    queryFn: async (): Promise<MyInvitation[]> => {
      const { data, error } = await supabase.rpc('my_invitations');
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useAcceptInvitation() {
  const { refreshBusiness } = useAuth();
  return useMutation({
    mutationFn: async (invitationId: string) => {
      const { error } = await supabase.rpc('accept_invitation', { p_invitation_id: invitationId });
      if (error) throw error;
    },
    onSuccess: () => refreshBusiness(),
  });
}
