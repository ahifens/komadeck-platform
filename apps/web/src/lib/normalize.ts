/** Igual que public.normalize_text en SQL: minúsculas y sin tildes. */
export function normalizeText(t: string | null | undefined): string {
  return (t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}
