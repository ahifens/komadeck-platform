import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import type { SocialPostRow, WorkImageRow, WorkRow } from '@komadeck/shared/types';
import type { WorkInput } from '@komadeck/shared/schemas';
import { supabase } from '@/lib/supabase';
import { compressImage, uploadToBucket } from '@/lib/images';
import { revalidateWeb } from '@/lib/revalidate';
import { publishToSocial } from './social';
import { planImageChanges, storagePath, uniqueSlug, type DraftImage } from '@/features/works/logic';
import { qk } from './keys';

export type WorkWithImages = WorkRow & { images: WorkImageRow[]; social: SocialPostRow[] };

async function fetchWorks(businessId: string): Promise<WorkWithImages[]> {
  const { data: works, error } = await supabase
    .from('works')
    .select('*')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  if (!works.length) return [];
  const ids = works.map((w) => w.id);
  const [{ data: images, error: e1 }, { data: social, error: e2 }] = await Promise.all([
    supabase.from('work_images').select('*').in('work_id', ids).order('position'),
    supabase.from('social_posts').select('*').in('work_id', ids),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  return works.map((w) => ({
    ...w,
    images: (images ?? []).filter((i) => i.work_id === w.id),
    social: (social ?? []).filter((s) => s.work_id === w.id),
  }));
}

export function useWorks(businessId: string) {
  return useQuery({ queryKey: qk.works(businessId), queryFn: () => fetchWorks(businessId) });
}

export function useWork(businessId: string, id: string | undefined) {
  const list = useWorks(businessId);
  return { ...list, data: id ? list.data?.find((w) => w.id === id) : undefined };
}

export type SaveWorkInput = {
  businessId: string;
  /** undefined = nuevo trabajo */
  existing?: WorkWithImages;
  values: WorkInput;
  images: DraftImage[];
  onProgress?: (done: number, total: number) => void;
};

/** Guarda un trabajo: datos, fotos (comprimidas y subidas), orden y revalidación de la web. */
export async function saveWork({
  businessId,
  existing,
  values,
  images,
  onProgress,
}: SaveWorkInput): Promise<WorkRow> {
  const fields = {
    title: values.title,
    description: values.description || null,
    category: values.category || null,
    published: values.published,
    publish_to_social: values.publish_to_social,
    social_text: values.social_text || null,
  };

  let work: WorkRow;
  if (existing) {
    const { data, error } = await supabase
      .from('works')
      .update(fields)
      .eq('id', existing.id)
      .select()
      .single();
    if (error) throw error;
    work = data;
  } else {
    const { data: taken } = await supabase
      .from('works')
      .select('slug')
      .eq('business_id', businessId);
    const slug = uniqueSlug(
      values.title,
      (taken ?? []).map((t) => t.slug),
    );
    const { data, error } = await supabase
      .from('works')
      .insert({ ...fields, business_id: businessId, slug })
      .select()
      .single();
    if (error) throw error;
    work = data;
  }

  const plan = planImageChanges(existing?.images ?? [], images);
  const total = plan.uploads.length;
  let done = 0;
  onProgress?.(done, total);

  for (const { image, position } of plan.uploads) {
    const compressed = await compressImage(image.localUri, image.width, image.height);
    const path = storagePath(businessId, work.id, Crypto.randomUUID());
    await uploadToBucket('works', path, compressed.uri);
    const { error } = await supabase.from('work_images').insert({
      work_id: work.id,
      business_id: businessId,
      storage_path: path,
      width: compressed.width,
      height: compressed.height,
      alt: image.alt || values.title,
      position,
    });
    if (error) throw error;
    onProgress?.(++done, total);
  }

  for (const u of plan.positionUpdates) {
    const { error } = await supabase
      .from('work_images')
      .update({ position: u.position })
      .eq('id', u.id);
    if (error) throw error;
  }

  if (plan.deletes.length) {
    const { error } = await supabase
      .from('work_images')
      .delete()
      .in(
        'id',
        plan.deletes.map((d) => d.id),
      );
    if (error) throw error;
    const files = plan.deletes.map((d) => d.storage_path).filter((p) => !p.startsWith('demo/'));
    if (files.length) await supabase.storage.from('works').remove(files);
  }

  void revalidateWeb();
  // Publicación en redes vía Make (solo redes nuevas; las ya publicadas no se repiten).
  if (work.published && work.publish_to_social) {
    await publishToSocial(work.id).catch((e) => console.warn('redes: no se pudo enviar a Make', e));
  }
  return work;
}

export async function deleteWork(work: WorkWithImages) {
  const files = work.images.map((i) => i.storage_path).filter((p) => !p.startsWith('demo/'));
  const { error } = await supabase.from('works').delete().eq('id', work.id);
  if (error) throw error;
  if (files.length) await supabase.storage.from('works').remove(files);
  void revalidateWeb();
}

export function useSaveWork() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveWork,
    onSuccess: (_w, v) => {
      void qc.invalidateQueries({ queryKey: qk.works(v.businessId) });
      void qc.invalidateQueries({ queryKey: qk.dashboard(v.businessId) });
    },
  });
}

export function useDeleteWork(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteWork,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.works(businessId) });
      void qc.invalidateQueries({ queryKey: qk.dashboard(businessId) });
    },
  });
}
