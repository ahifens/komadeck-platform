import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { resolveImageUrl } from '@komadeck/shared/supabase';
import { fitWithin, JPEG_QUALITY } from '@/features/works/logic';
import { env } from './env';
import { supabase } from './supabase';

/** Comprime una foto antes de subirla: lado largo ≤ 2048 px, JPEG 80 %. */
export async function compressImage(uri: string, width: number, height: number) {
  const size = fitWithin(width, height);
  const ctx = ImageManipulator.manipulate(uri);
  if (size.width !== width || size.height !== height) ctx.resize(size);
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
  return { uri: out.uri, width: out.width, height: out.height };
}

export async function uploadToBucket(bucket: 'works' | 'logos', path: string, localUri: string) {
  const bytes = await new File(localUri).arrayBuffer();
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
}

export function publicImageUrl(
  path: string | null | undefined,
  bucket: 'works' | 'logos' = 'works',
) {
  return resolveImageUrl(path, { supabaseUrl: env.supabaseUrl, webUrl: env.webUrl, bucket });
}
