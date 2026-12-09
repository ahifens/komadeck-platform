/** Paso de la verificación en dos pasos según el nivel de la sesión (AAL) de Supabase. */
export type MfaStep = 'enroll' | 'verify' | 'ok';

export function mfaStep(
  current: string | null | undefined,
  next: string | null | undefined,
): MfaStep {
  if (current === 'aal2') return 'ok';
  // next = aal2 → ya tiene un dispositivo verificado y falta el código de esta sesión.
  if (next === 'aal2') return 'verify';
  // Obligatoria para todo el equipo: sin dispositivo, hay que activarla.
  return 'enroll';
}

/** Código de 6 cifras (se ignoran espacios). */
export function cleanCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, 6);
}

/** Clave en grupos de 4 para copiarla a mano sin errores. */
export function groupSecret(secret: string): string {
  return secret.replace(/(.{4})/g, '$1 ').trim();
}

/** El QR de Supabase llega como data URI SVG; react-native-svg necesita el XML. */
export function svgFromDataUri(uri: string): string {
  const i = uri.indexOf(',');
  const body = i >= 0 ? uri.slice(i + 1) : uri;
  return /;base64,/.test(uri.slice(0, i + 1)) ? atob(body) : decodeURIComponent(body);
}
