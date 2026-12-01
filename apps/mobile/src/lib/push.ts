import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { supabase } from './supabase';

let currentToken: string | null = null;

export type PushStatus = 'granted' | 'denied' | 'unsupported' | 'no-project' | 'error';

/** Muestra las notificaciones también con la app abierta. */
export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

/**
 * Pide permiso (si `ask`), obtiene el token de Expo y lo guarda en la base de datos.
 * Necesita un móvil real y el EAS_PROJECT_ID en .env.
 */
export async function registerForPush({ ask }: { ask: boolean }): Promise<PushStatus> {
  try {
    if (!Device.isDevice) return 'unsupported';
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('messages', {
        name: 'Mensajes',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: '#FF2E93',
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && ask)
      status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return 'denied';

    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    if (!projectId) return 'no-project';
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('register_push_token', {
      p_token: token,
      p_platform: Platform.OS,
    });
    if (error) throw error;
    currentToken = token;
    return 'granted';
  } catch (e) {
    console.warn('push: no se pudo registrar', e);
    return 'error';
  }
}

/** Al cerrar sesión, este móvil deja de recibir avisos de ese negocio. */
export async function unregisterPush() {
  if (!currentToken) return;
  await supabase.rpc('unregister_push_token', { p_token: currentToken });
  currentToken = null;
}
