import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import type { ClientRow, ConversationRow, MessageRow } from '@komadeck/shared/types';
import { supabase } from '@/lib/supabase';
import type { InboxItem } from '@/features/messages/logic';
import { qk } from './keys';

export const msgKeys = {
  inbox: (businessId: string) => ['inbox', businessId] as const,
  conversation: (id: string) => ['conversation', id] as const,
};

export function useInbox(businessId: string) {
  return useQuery({
    queryKey: msgKeys.inbox(businessId),
    queryFn: async (): Promise<InboxItem[]> => {
      const { data: convs, error } = await supabase
        .from('conversations')
        .select('*')
        .eq('business_id', businessId)
        .order('last_message_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      const ids = [...new Set(convs.map((c) => c.client_id))];
      const { data: clients, error: e2 } = ids.length
        ? await supabase.from('clients').select('id, name, email').in('id', ids)
        : { data: [] as Pick<ClientRow, 'id' | 'name' | 'email'>[], error: null };
      if (e2) throw e2;
      return convs.map((c) => ({
        ...c,
        client: clients?.find((cl) => cl.id === c.client_id) ?? {
          id: c.client_id,
          name: 'Cliente',
          email: null,
        },
      }));
    },
  });
}

export type ConversationDetail = {
  conversation: ConversationRow;
  client: ClientRow;
  messages: MessageRow[];
};

export function useConversation(id: string) {
  return useQuery({
    queryKey: msgKeys.conversation(id),
    queryFn: async (): Promise<ConversationDetail> => {
      const { data: conversation, error } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', id)
        .single();
      if (error) throw error;
      const [{ data: client, error: e1 }, { data: messages, error: e2 }] = await Promise.all([
        supabase.from('clients').select('*').eq('id', conversation.client_id).single(),
        supabase.from('messages').select('*').eq('conversation_id', id).order('created_at'),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
      return { conversation, client, messages: messages ?? [] };
    },
  });
}

/** Escucha cambios en tiempo real (mensajes y conversaciones del negocio) y refresca la caché. */
export function useMessagesRealtime(businessId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!businessId) return;
    const refresh = (conversationId?: string) => {
      void qc.invalidateQueries({ queryKey: msgKeys.inbox(businessId) });
      void qc.invalidateQueries({ queryKey: qk.dashboard(businessId) });
      if (conversationId)
        void qc.invalidateQueries({ queryKey: msgKeys.conversation(conversationId) });
    };
    const channel = supabase
      .channel(`business:${businessId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `business_id=eq.${businessId}` },
        (p) => refresh((p.new as { conversation_id?: string })?.conversation_id),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'conversations',
          filter: `business_id=eq.${businessId}`,
        },
        () => refresh(),
      )
      // Make actualiza el estado de las publicaciones en redes.
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'social_posts',
          filter: `business_id=eq.${businessId}`,
        },
        () => void qc.invalidateQueries({ queryKey: qk.works(businessId) }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [businessId, qc]);
}

export function useMarkRead(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (conversationId: string) => {
      const { error } = await supabase.rpc('mark_conversation_read', {
        p_conversation_id: conversationId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: msgKeys.inbox(businessId) });
      void qc.invalidateQueries({ queryKey: qk.dashboard(businessId) });
    },
  });
}

export type SendResult = { delivery?: 'sent' | 'simulated' | 'failed'; error?: string };

/** Responder: chat → directo a la base de datos (Realtime lo lleva a la web); correo → Edge Function email-send. */
export function useSendMessage(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      conversation,
      body,
    }: {
      conversation: ConversationRow;
      body: string;
    }): Promise<SendResult> => {
      if (conversation.channel === 'chat') {
        const { error } = await supabase.from('messages').insert({
          conversation_id: conversation.id,
          business_id: businessId,
          author: 'business',
          body,
        });
        if (error) throw error;
        return {};
      }
      const { data, error } = await supabase.functions.invoke<SendResult>('email-send', {
        body: { conversationId: conversation.id, body },
      });
      if (error) {
        if (error instanceof FunctionsHttpError) {
          const payload = (await error.context.json().catch(() => ({}))) as SendResult;
          // 502 = guardado pero no enviado: lo mostramos en la conversación, no como fallo total.
          if (payload.delivery === 'failed') return payload;
          throw new Error(payload.error ?? 'No se pudo enviar el correo.');
        }
        throw error;
      }
      return data ?? {};
    },
    onSettled: (_r, _e, v) => {
      void qc.invalidateQueries({ queryKey: msgKeys.conversation(v.conversation.id) });
      void qc.invalidateQueries({ queryKey: msgKeys.inbox(businessId) });
    },
  });
}
