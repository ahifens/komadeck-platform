import type { ClientRow, ClientStatus } from '@komadeck/shared/types';

const norm = (s: string | null | undefined) =>
  (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const digits = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '');

export type ClientFilter = { query: string; status: ClientStatus | 'all' };

/** Busca por nombre, email o teléfono (sin tildes) y filtra por estado. */
export function filterClients<T extends Pick<ClientRow, 'name' | 'email' | 'phone' | 'status'>>(
  clients: T[],
  { query, status }: ClientFilter,
): T[] {
  const q = norm(query.trim());
  const qDigits = digits(query);
  return clients.filter((c) => {
    if (status !== 'all' && c.status !== status) return false;
    if (!q) return true;
    return (
      norm(c.name).includes(q) ||
      norm(c.email).includes(q) ||
      (qDigits.length >= 3 && digits(c.phone).includes(qDigits))
    );
  });
}

/** Cuenta clientes por estado (para las píldoras de filtro). */
export function countByStatus(
  clients: Pick<ClientRow, 'status'>[],
): Record<ClientStatus | 'all', number> {
  const out = {
    all: clients.length,
    new: 0,
    in_conversation: 0,
    quote_sent: 0,
    client: 0,
    lost: 0,
  };
  for (const c of clients) out[c.status]++;
  return out;
}

/** "hace 3 h", "ayer", "12 nov." */
export function relativeTime(iso: string | null, now = Date.now()): string {
  if (!iso) return '';
  const diff = Math.max(0, now - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'ayer';
  if (d < 7) return `hace ${d} días`;
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(new Date(iso));
}
