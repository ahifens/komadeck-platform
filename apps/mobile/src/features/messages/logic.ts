import type { Channel, ConversationRow } from '@komadeck/shared/types';

export type InboxFilter = { unreadOnly: boolean; channel: Channel | 'all' };
export type InboxItem = ConversationRow & {
  client: { id: string; name: string; email: string | null };
};

/** Filtra la bandeja unificada y ordena por el último mensaje. */
export function filterInbox(items: InboxItem[], f: InboxFilter): InboxItem[] {
  return items
    .filter(
      (c) =>
        (!f.unreadOnly || c.unread_count > 0) && (f.channel === 'all' || c.channel === f.channel),
    )
    .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
}

export function inboxCounts(items: InboxItem[]) {
  return {
    all: items.length,
    unread: items.filter((c) => c.unread_count > 0).length,
    chat: items.filter((c) => c.channel === 'chat').length,
    email: items.filter((c) => c.channel === 'email').length,
  };
}

/** Iniciales para el avatar: "Marta Peña" → "MP". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    (parts[0]?.[0] ?? '?') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')
  ).toUpperCase();
}

/** Extrae el conversationId de los datos de una notificación push. */
export function conversationFromNotification(data: unknown): string | null {
  const id =
    data && typeof data === 'object' && 'conversationId' in data
      ? (data as { conversationId: unknown }).conversationId
      : null;
  return typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}
