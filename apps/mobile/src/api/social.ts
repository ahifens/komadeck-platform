import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SocialNetwork } from '@komadeck/shared/types';
import { invokeFunction } from '@/lib/functions';
import { qk } from './keys';

export type PublishResult = { ok: boolean; networks: SocialNetwork[]; error?: string };

export function publishToSocial(workId: string, retry?: SocialNetwork[]) {
  return invokeFunction<PublishResult>('social-publish', { workId, retry });
}

export function usePublishToSocial(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ workId, retry }: { workId: string; retry?: SocialNetwork[] }) =>
      publishToSocial(workId, retry),
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.works(businessId) }),
  });
}
