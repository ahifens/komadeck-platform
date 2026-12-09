import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminPinResult } from '@komadeck/shared/types';
import { supabase } from '@/lib/supabase';

export const adminKey = ['admin-pin'] as const;

export type AdminStatus = {
  hasPin: boolean;
  unlockedUntil: string | null;
  lockedUntil: string | null;
  canReset: boolean;
};

/** Estado del PIN del panel de administración (solo dueño y administradores). */
export function useAdminStatus(enabled: boolean) {
  return useQuery({
    queryKey: adminKey,
    enabled,
    queryFn: async (): Promise<AdminStatus> => {
      const { data, error } = await supabase.rpc('admin_pin_status');
      if (error) throw error;
      const r = data?.[0];
      return {
        hasPin: !!r?.has_pin,
        unlockedUntil: r?.unlocked_until ?? null,
        lockedUntil: r?.locked_until ?? null,
        canReset: !!r?.can_reset,
      };
    },
  });
}

function firstResult(data: AdminPinResult[] | null): AdminPinResult {
  return (
    data?.[0] ?? { ok: false, message: 'No hemos podido comprobar el PIN', unlocked_until: null }
  );
}

export function useUnlockAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (pin: string) => {
      const { data, error } = await supabase.rpc('unlock_admin', { p_pin: pin });
      if (error) throw error;
      return firstResult(data);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: adminKey }),
  });
}

export function useSetAdminPin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ pin, current }: { pin: string; current?: string }) => {
      const { data, error } = await supabase.rpc('set_admin_pin', {
        p_new: pin,
        p_current: current ?? null,
      });
      if (error) throw error;
      return firstResult(data);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: adminKey }),
  });
}

export function useLockAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('lock_admin');
      if (error) throw error;
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: adminKey }),
  });
}
