import { useEffect, type ReactNode } from 'react';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useMessagesRealtime } from '@/api/messages';
import { conversationFromNotification } from '@/features/messages/logic';
import { configureNotificationHandler, registerForPush } from '@/lib/push';
import { useAuth } from './AuthProvider';

configureNotificationHandler();

/** Registra el móvil para push, abre la conversación al tocar un aviso y activa el tiempo real. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { business } = useAuth();
  const businessId = business?.id;
  useMessagesRealtime(businessId);

  useEffect(() => {
    if (!businessId) return;
    // Pide permiso la primera vez que hay negocio; luego solo refresca el token.
    void registerForPush({ ask: true });
  }, [businessId]);

  useEffect(() => {
    if (!businessId) return;
    const open = (data: unknown) => {
      const id = conversationFromNotification(data);
      if (id) return router.push(`/messages/${id}`);
      const clientId = (data as { clientId?: unknown } | null)?.clientId;
      if (typeof clientId === 'string' && /^[0-9a-f-]{36}$/i.test(clientId))
        router.push(`/clients/${clientId}`);
    };
    // App abierta desde una notificación estando cerrada.
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last.notification.request.content.data);
    const sub = Notifications.addNotificationResponseReceivedListener((r) =>
      open(r.notification.request.content.data),
    );
    return () => sub.remove();
  }, [businessId]);

  return <>{children}</>;
}
