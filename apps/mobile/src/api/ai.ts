import { useMutation } from '@tanstack/react-query';
import { invokeFunction } from '@/lib/functions';

export type SocialVariant = { tone: 'cercano' | 'profesional' | 'breve'; text: string };

/** Claude propone 3 textos para redes. El empresario elige y edita. */
export function useSuggestSocial() {
  return useMutation({
    mutationFn: (work: { title: string; description?: string; category?: string }) =>
      invokeFunction<{ variants: SocialVariant[] }>('ai-social-text', work),
  });
}

/** Claude redacta un borrador de respuesta. Nunca se envía solo. */
export function useSuggestReply() {
  return useMutation({
    mutationFn: (conversationId: string) =>
      invokeFunction<{ reply: string; missingInfo: string[] }>('ai-reply-suggest', {
        conversationId,
      }),
  });
}
