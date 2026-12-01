/** Variables públicas de la app (EXPO_PUBLIC_*). Nunca pongas aquí claves secretas. */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  webUrl: process.env.EXPO_PUBLIC_WEB_URL ?? 'http://localhost:3000',
};

export const isConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);
