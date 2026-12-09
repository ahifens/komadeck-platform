/** Minutos (redondeados hacia arriba) hasta que el panel se bloquee. */
export function minutesLeft(until: string | null, now = Date.now()): number {
  if (!until) return 0;
  return Math.max(0, Math.ceil((Date.parse(until) - now) / 60000));
}

export function isUnlocked(until: string | null, now = Date.now()): boolean {
  return !!until && Date.parse(until) > now;
}

/** «14:35» en hora local, para avisar de cuándo se puede volver a probar. */
export function clock(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function onlyDigits(v: string): string {
  return v.replace(/\D/g, '').slice(0, 6);
}
