import { useMutation } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import type { BusinessRow } from '@komadeck/shared/types';
import { supabase } from '@/lib/supabase';
import { compressImage, uploadToBucket } from '@/lib/images';
import { revalidateWeb } from '@/lib/revalidate';
import { useAuth } from '@/providers/AuthProvider';

type BusinessPatch = Partial<
  Omit<BusinessRow, 'id' | 'owner_id' | 'is_demo' | 'created_at' | 'updated_at'>
>;

export function useUpdateBusiness() {
  const { business, refreshBusiness, isManager } = useAuth();
  return useMutation({
    mutationFn: async (patch: BusinessPatch) => {
      if (!business) throw new Error('Sin negocio');
      if (!isManager)
        throw new Error('Solo el dueño o un administrador pueden cambiar los datos del negocio.');
      const { error } = await supabase.from('businesses').update(patch).eq('id', business.id);
      if (error) throw error;
      const slugChanged = patch.slug && patch.slug !== business.slug;
      void revalidateWeb(slugChanged ? { previousSlug: business.slug } : undefined);
    },
    onSuccess: () => refreshBusiness(),
  });
}

/** Sube logo o portada al bucket "logos" y guarda la ruta en el negocio. */
export function useUploadBrandImage() {
  const { business, refreshBusiness, isManager } = useAuth();
  return useMutation({
    mutationFn: async ({
      kind,
      uri,
      width,
      height,
    }: {
      kind: 'logo' | 'cover';
      uri: string;
      width: number;
      height: number;
    }) => {
      if (!business) throw new Error('Sin negocio');
      if (!isManager)
        throw new Error('Solo el dueño o un administrador pueden cambiar el logo y la portada.');
      const img = await compressImage(uri, width, height);
      const path = `${business.id}/${kind}-${Crypto.randomUUID()}.jpg`;
      await uploadToBucket('logos', path, img.uri);
      const column = kind === 'logo' ? 'logo_url' : 'cover_url';
      const previous = business[column];
      const patch = kind === 'logo' ? { logo_url: path } : { cover_url: path };
      const { error } = await supabase.from('businesses').update(patch).eq('id', business.id);
      if (error) throw error;
      if (previous && !previous.startsWith('demo/') && !/^https?:/.test(previous)) {
        await supabase.storage.from('logos').remove([previous]);
      }
      void revalidateWeb();
    },
    onSuccess: () => refreshBusiness(),
  });
}
