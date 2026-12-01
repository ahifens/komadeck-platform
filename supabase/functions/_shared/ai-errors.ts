// Errores de Claude traducidos a respuestas HTTP (compartido por las funciones de IA).
export class AiRefusalError extends Error {}
export class AiNotConfiguredError extends Error {}
export class AiBusyError extends Error {}

export function aiErrorResponse(e: unknown): { status: number; error: string } {
  if (e instanceof AiNotConfiguredError)
    return {
      status: 503,
      error:
        'Las sugerencias de Claude no están configuradas todavía (falta la clave de Anthropic).',
    };
  if (e instanceof AiRefusalError)
    return {
      status: 422,
      error: 'Claude no ha podido generar una sugerencia para este contenido. Escríbela tú.',
    };
  if (e instanceof AiBusyError)
    return { status: 503, error: 'Claude está muy ocupado ahora mismo. Prueba en un minuto.' };
  return { status: 500, error: 'No se pudo generar la sugerencia. Inténtalo de nuevo.' };
}
