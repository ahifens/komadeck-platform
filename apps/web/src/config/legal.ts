/**
 * Datos del titular de la plataforma para la política de privacidad y el aviso legal.
 * ⚠️ RELLENA ESTOS DATOS antes de publicar y haz revisar los textos por un profesional.
 */
export const legal = {
  owner: process.env.NEXT_PUBLIC_LEGAL_OWNER ?? '[Nombre o razón social del titular]',
  taxId: process.env.NEXT_PUBLIC_LEGAL_TAX_ID ?? '[NIF/CIF]',
  address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS ?? '[Domicilio completo]',
  email: process.env.NEXT_PUBLIC_LEGAL_EMAIL ?? '[email de contacto]',
  registry: process.env.NEXT_PUBLIC_LEGAL_REGISTRY ?? '[Datos registrales, si aplica]',
  domain: process.env.NEXT_PUBLIC_SITE_URL ?? 'https://komadeck.app',
  lastUpdated: '1 de diciembre de 2026',
};
