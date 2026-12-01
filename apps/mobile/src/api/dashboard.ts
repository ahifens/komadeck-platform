import { useQuery } from '@tanstack/react-query';
import type { WorkRow } from '@komadeck/shared/types';
import { supabase } from '@/lib/supabase';
import { qk } from './keys';

export type Dashboard = {
  unreadMessages: number;
  unreadConversations: number;
  newClients: number;
  latestWorks: (Pick<WorkRow, 'id' | 'title' | 'published' | 'created_at'> & {
    cover: string | null;
  })[];
};

export function useDashboard(businessId: string) {
  return useQuery({
    queryKey: qk.dashboard(businessId),
    queryFn: async (): Promise<Dashboard> => {
      const [convs, clients, works] = await Promise.all([
        supabase
          .from('conversations')
          .select('unread_count')
          .eq('business_id', businessId)
          .gt('unread_count', 0),
        supabase
          .from('clients')
          .select('id', { count: 'exact', head: true })
          .eq('business_id', businessId)
          .eq('status', 'new'),
        supabase
          .from('works')
          .select('id, title, published, created_at')
          .eq('business_id', businessId)
          .order('created_at', { ascending: false })
          .limit(3),
      ]);
      for (const r of [convs, clients, works]) if (r.error) throw r.error;
      const ids = (works.data ?? []).map((w) => w.id);
      const { data: covers } = ids.length
        ? await supabase
            .from('work_images')
            .select('work_id, storage_path')
            .in('work_id', ids)
            .eq('position', 0)
        : { data: [] as { work_id: string; storage_path: string }[] };
      return {
        unreadMessages: (convs.data ?? []).reduce((n, c) => n + c.unread_count, 0),
        unreadConversations: (convs.data ?? []).length,
        newClients: clients.count ?? 0,
        latestWorks: (works.data ?? []).map((w) => ({
          ...w,
          cover: covers?.find((c) => c.work_id === w.id)?.storage_path ?? null,
        })),
      };
    },
  });
}
