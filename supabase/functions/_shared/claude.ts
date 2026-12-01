// Cliente de Claude para las Edge Functions (Deno). La clave ANTHROPIC_API_KEY solo vive aquí.
import Anthropic from 'npm:@anthropic-ai/sdk@1';

export const CLAUDE_MODEL = 'claude-opus-5-5';

import { AiBusyError, AiNotConfiguredError, AiRefusalError } from './ai-errors.ts';

let client: Anthropic | null = null;
function getClient(): Anthropic {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new AiNotConfiguredError('Falta ANTHROPIC_API_KEY');
  client ??= new Anthropic({ apiKey });
  return client;
}

/**
 * Pide a Claude una respuesta JSON que cumple `schema` (salida estructurada).
 * - Esfuerzo bajo: son textos cortos.
 * - Respaldo automático del servidor si el modelo rechaza la petición.
 */
export async function askClaudeJson(opts: {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
}): Promise<unknown> {
  try {
    const response: Anthropic.Beta.Messages.BetaMessage = await getClient().beta.messages.create({
      model: CLAUDE_MODEL,
      stream: false,
      max_tokens: 4096,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: opts.schema } },
      system: opts.system,
      messages: [{ role: 'user', content: opts.prompt }],
    });
    if (response.stop_reason === 'refusal')
      throw new AiRefusalError('Claude ha rechazado la petición');
    const text = response.content
      .flatMap((b: Anthropic.Beta.Messages.BetaContentBlock) => (b.type === 'text' ? [b.text] : []))
      .join('');
    return JSON.parse(text);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.InternalServerError)
      throw new AiBusyError((e as Error).message);
    if (e instanceof Anthropic.AuthenticationError)
      throw new AiNotConfiguredError('ANTHROPIC_API_KEY no válida');
    throw e;
  }
}
