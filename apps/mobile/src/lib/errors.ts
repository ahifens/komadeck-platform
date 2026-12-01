/** Traduce errores habituales de Supabase/red a mensajes en español con tuteo. */
export function friendlyError(error: unknown): string {
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message: unknown }).message)
        : '';
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  const msg = raw.toLowerCase();

  if (msg.includes('invalid login credentials'))
    return 'El email o la contraseña no son correctos.';
  if (msg.includes('email not confirmed'))
    return 'Confirma tu email antes de entrar (revisa tu bandeja de entrada).';
  if (msg.includes('user already registered'))
    return 'Ya existe una cuenta con ese email. Prueba a iniciar sesión.';
  if (msg.includes('password should be'))
    return 'La contraseña no cumple los requisitos de seguridad.';
  if (msg.includes('rate limit') || code === 'over_request_rate_limit')
    return 'Demasiados intentos. Espera un momento y vuelve a probar.';
  // Mensajes propios de la base de datos (ya en español): se muestran tal cual.
  if (code === '23505' && !msg.startsWith('duplicate key')) return raw;
  if (code === '23505' && msg.includes('slug')) return 'Esa dirección ya está en uso. Elige otra.';
  if (code === '23505') return 'Ya existe un registro con esos datos.';
  if (msg.includes('network request failed') || msg.includes('fetch failed'))
    return 'No hay conexión. Comprueba tu internet y vuelve a intentarlo.';
  return raw || 'Algo ha fallado. Vuelve a intentarlo.';
}
