import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DeadlineInput } from '@komadeck/shared/schemas';
import type { DeadlineRow, MemberColor } from '@komadeck/shared/types';
import { supabase } from '@/lib/supabase';

export const calendarKeys = {
  all: (businessId: string) => ['deadlines', businessId] as const,
  range: (businessId: string, from: string, to: string) =>
    ['deadlines', businessId, from, to] as const,
  one: (id: string) => ['deadline', id] as const,
};

/** Plazos entre dos fechas (incluidas), con avisos en tiempo real de todo el estudio. */
export function useDeadlines(businessId: string, from: string, to: string) {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel(`deadlines:${businessId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'deadlines',
          filter: `business_id=eq.${businessId}`,
        },
        () => void qc.invalidateQueries({ queryKey: calendarKeys.all(businessId) }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [businessId, qc]);

  return useQuery({
    queryKey: calendarKeys.range(businessId, from, to),
    queryFn: async (): Promise<DeadlineRow[]> => {
      const { data, error } = await supabase
        .from('deadlines')
        .select('*')
        .eq('business_id', businessId)
        .gte('due_date', from)
        .lte('due_date', to)
        .order('due_date')
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

export function useDeadline(id: string | undefined) {
  return useQuery({
    queryKey: calendarKeys.one(id ?? 'nuevo'),
    enabled: !!id,
    queryFn: async (): Promise<DeadlineRow> => {
      const { data, error } = await supabase.from('deadlines').select('*').eq('id', id!).single();
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveDeadline(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: DeadlineInput }) => {
      const row = { ...input, notes: input.notes || null };
      const { error } = id
        ? await supabase.from('deadlines').update(row).eq('id', id)
        : await supabase.from('deadlines').insert({ ...row, business_id: businessId });
      if (error) throw error;
    },
    onSuccess: (_d, { id }) => {
      void qc.invalidateQueries({ queryKey: calendarKeys.all(businessId) });
      if (id) void qc.invalidateQueries({ queryKey: calendarKeys.one(id) });
    },
  });
}

export function useToggleDeadline(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, done }: { id: string; done: boolean }) => {
      const { error } = await supabase.from('deadlines').update({ done }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: calendarKeys.all(businessId) }),
  });
}

export function useDeleteDeadline(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('deadlines').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: calendarKeys.all(businessId) }),
  });
}

/** Cambia el color de una persona en el calendario (RPC con permisos en la base de datos). */
export function useSetMemberColor(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, color }: { userId: string; color: MemberColor }) => {
      const { error } = await supabase.rpc('set_member_color', {
        p_user_id: userId,
        p_color: color,
      });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['team', businessId] }),
  });
}
