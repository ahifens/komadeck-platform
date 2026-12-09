// Notificaciones push con Expo. Sin dependencias de Deno (se testea con Vitest).

/** 'payment' (señal pagada) siempre se avisa: es dinero recibido. */
export type PushKind = 'message' | 'new_client' | 'social' | 'payment';

export type NotificationSettings = { messages: boolean; new_clients: boolean; social: boolean };

export type PushTarget = { tokens: string[]; settings: NotificationSettings };

export type PushPayload = {
  kind: PushKind;
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

export type NotifierDeps = {
  /** Tokens y preferencias del negocio. */
  getTarget: (businessId: string) => Promise<PushTarget>;
  /** Borra tokens que Expo marca como no registrados (app desinstalada). */
  deleteTokens: (tokens: string[]) => Promise<void>;
  fetch: typeof fetch;
  accessToken?: string;
};

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

function allowed(kind: PushKind, s: NotificationSettings) {
  if (kind === 'payment') return true;
  return kind === 'message' ? s.messages : kind === 'new_client' ? s.new_clients : s.social;
}

/** Envía la notificación a todos los móviles del negocio, respetando sus preferencias. */
export function createNotifier(deps: NotifierDeps) {
  return async function notify(
    businessId: string,
    payload: PushPayload,
  ): Promise<{ sent: number; skipped?: string }> {
    const { tokens, settings } = await deps.getTarget(businessId);
    if (!tokens.length) return { sent: 0, skipped: 'sin dispositivos' };
    if (!allowed(payload.kind, settings)) return { sent: 0, skipped: 'desactivado en ajustes' };

    const messages = tokens.map((to) => ({
      to,
      title: payload.title,
      body: payload.body.length > 140 ? `${payload.body.slice(0, 139)}…` : payload.body,
      data: payload.data ?? {},
      sound: 'default',
      channelId: 'messages',
      priority: 'high',
    }));
    const res = await deps.fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(deps.accessToken ? { Authorization: `Bearer ${deps.accessToken}` } : {}),
      },
      body: JSON.stringify(messages),
    });
    if (!res.ok) throw new Error(`Expo push respondió ${res.status}`);
    const json = (await res.json()) as {
      data?: { status: string; details?: { error?: string } }[];
    };
    const dead = (json.data ?? [])
      .map((r, i) =>
        r.status === 'error' && r.details?.error === 'DeviceNotRegistered' ? tokens[i] : null,
      )
      .filter((t): t is string => !!t);
    if (dead.length) await deps.deleteTokens(dead);
    return { sent: tokens.length - dead.length };
  };
}

export type Notify = ReturnType<typeof createNotifier>;
