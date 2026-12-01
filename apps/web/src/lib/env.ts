export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  useFixtures: process.env.KOMADECK_FIXTURES === '1',
};

/** Endpoint de la Edge Function del formulario. */
export const contactEndpoint =
  process.env.NEXT_PUBLIC_CONTACT_ENDPOINT ??
  `${env.supabaseUrl.replace(/\/$/, '')}/functions/v1/contact-submit`;
