import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ClientRow, ConversationRow, MessageRow, WorkRow } from '@komadeck/shared/types';
import type { ClientInput } from '@komadeck/shared/schemas';
import { supabase } from '@/lib/supabase';
import { qk } from './keys';

export function useClients(businessId: string) {
  return useQuery({
    queryKey: qk.clients(businessId),
    queryFn: async (): Promise<ClientRow[]> => {
      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .eq('business_id', businessId)
        .order('last_contact_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export type ClientDetail = {
  client: ClientRow;
  conversations: (ConversationRow & { messages: MessageRow[] })[];
  works: Pick<WorkRow, 'id' | 'title' | 'category' | 'published'>[];
};

export function useClient(id: string) {
  return useQuery({
    queryKey: qk.client(id),
    queryFn: async (): Promise<ClientDetail> => {
      const { data: client, error } = await supabase
        .from('clients')
        .select('*')
        .eq('id', id)
        .single();
      if (error) throw error;
      const [{ data: convs, error: e1 }, { data: links, error: e2 }] = await Promise.all([
        supabase
          .from('conversations')
          .select('*')
          .eq('client_id', id)
          .order('last_message_at', { ascending: false }),
        supabase.from('client_works').select('work_id').eq('client_id', id),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
      const convIds = (convs ?? []).map((c) => c.id);
      const workIds = (links ?? []).map((l) => l.work_id);
      const [{ data: messages, error: e3 }, { data: works, error: e4 }] = await Promise.all([
        convIds.length
          ? supabase.from('messages').select('*').in('conversation_id', convIds).order('created_at')
          : Promise.resolve({ data: [] as MessageRow[], error: null }),
        workIds.length
          ? supabase.from('works').select('id, title, category, published').in('id', workIds)
          : Promise.resolve({ data: [] as ClientDetail['works'], error: null }),
      ]);
      if (e3) throw e3;
      if (e4) throw e4;
      return {
        client,
        conversations: (convs ?? []).map((c) => ({
          ...c,
          messages: (messages ?? []).filter((m) => m.conversation_id === c.id),
        })),
        works: works ?? [],
      };
    },
  });
}

function useInvalidateClients(businessId: string) {
  const qc = useQueryClient();
  return (id?: string) => {
    void qc.invalidateQueries({ queryKey: qk.clients(businessId) });
    void qc.invalidateQueries({ queryKey: qk.dashboard(businessId) });
    if (id) void qc.invalidateQueries({ queryKey: qk.client(id) });
  };
}

export function useCreateClient(businessId: string) {
  const invalidate = useInvalidateClients(businessId);
  return useMutation({
    mutationFn: async (values: ClientInput) => {
      const { data, error } = await supabase
        .from('clients')
        .insert({
          ...values,
          email: values.email ?? null,
          phone: values.phone ?? null,
          business_id: businessId,
          origin: 'manual',
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (c) => invalidate(c.id),
  });
}

export function useUpdateClient(businessId: string) {
  const invalidate = useInvalidateClients(businessId);
  return useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<
        Pick<
          ClientRow,
          'name' | 'email' | 'phone' | 'status' | 'notes' | 'tax_id' | 'billing_address'
        >
      >;
    }) => {
      const { data, error } = await supabase
        .from('clients')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (c) => invalidate(c.id),
  });
}

export function useDeleteClient(businessId: string) {
  const invalidate = useInvalidateClients(businessId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('clients').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidate(),
  });
}

export function useLinkWork(businessId: string) {
  const invalidate = useInvalidateClients(businessId);
  return useMutation({
    mutationFn: async ({
      clientId,
      workId,
      linked,
    }: {
      clientId: string;
      workId: string;
      linked: boolean;
    }) => {
      const q = linked
        ? supabase
            .from('client_works')
            .insert({ client_id: clientId, work_id: workId, business_id: businessId })
        : supabase.from('client_works').delete().eq('client_id', clientId).eq('work_id', workId);
      const { error } = await q;
      if (error) throw error;
      return clientId;
    },
    onSuccess: (clientId) => invalidate(clientId),
  });
}
