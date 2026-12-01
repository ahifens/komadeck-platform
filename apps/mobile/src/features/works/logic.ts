import { slugify } from '@komadeck/shared/schemas';

/** Lado largo máximo de las fotos subidas (px). Suficiente para la web en pantallas retina. */
export const MAX_IMAGE_SIDE = 2048;
export const JPEG_QUALITY = 0.8;

/** Reduce (nunca amplía) para que el lado largo no pase de `max`, manteniendo proporción. */
export function fitWithin(
  width: number,
  height: number,
  max = MAX_IMAGE_SIDE,
): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= max || long <= 0) return { width, height };
  const scale = max / long;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Slug único dentro del negocio: "mesa-nogal", "mesa-nogal-2", … */
export function uniqueSlug(title: string, taken: Iterable<string>): string {
  const base = slugify(title) || 'trabajo';
  const set = new Set(taken);
  if (!set.has(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const candidate = `${base}-${i}`.slice(0, 60);
    if (!set.has(candidate)) return candidate;
  }
  return `${base}-${Date.now()}`;
}

export type ExistingImage = {
  kind: 'existing';
  id: string;
  storage_path: string;
  width: number | null;
  height: number | null;
  alt: string | null;
};
export type NewImage = {
  kind: 'new';
  key: string;
  localUri: string;
  width: number;
  height: number;
  alt?: string;
};
export type DraftImage = ExistingImage | NewImage;

export type ImagePlan = {
  deletes: ExistingImage[];
  uploads: { image: NewImage; position: number }[];
  positionUpdates: { id: string; position: number }[];
};

/** Compara las imágenes guardadas con el borrador y devuelve qué subir, borrar y reordenar. */
export function planImageChanges(
  saved: { id: string; storage_path: string; position: number }[],
  draft: DraftImage[],
): ImagePlan {
  const keptIds = new Set(
    draft.filter((d): d is ExistingImage => d.kind === 'existing').map((d) => d.id),
  );
  const deletes = saved
    .filter((s) => !keptIds.has(s.id))
    .map((s) => ({
      kind: 'existing' as const,
      id: s.id,
      storage_path: s.storage_path,
      width: null,
      height: null,
      alt: null,
    }));
  const uploads: ImagePlan['uploads'] = [];
  const positionUpdates: ImagePlan['positionUpdates'] = [];
  draft.forEach((d, position) => {
    if (d.kind === 'new') uploads.push({ image: d, position });
    else if (saved.find((s) => s.id === d.id)?.position !== position)
      positionUpdates.push({ id: d.id, position });
  });
  return { deletes, uploads, positionUpdates };
}

/** Mueve un elemento de la lista (para reordenar fotos). */
export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item!);
  return copy;
}

/** Ruta en el bucket "works": {business_id}/{work_id}/{id}.jpg (la RLS exige el business_id delante). */
export function storagePath(businessId: string, workId: string, fileId: string): string {
  return `${businessId}/${workId}/${fileId}.jpg`;
}
