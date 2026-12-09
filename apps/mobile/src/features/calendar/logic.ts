import type { BusinessMemberRow, DeadlineRow } from '@komadeck/shared/types';
import { memberColorHex } from '@komadeck/shared/types';

export const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const pad = (n: number) => String(n).padStart(2, '0');

/** Fecha local en formato AAAA-MM-DD (sin zona horaria). */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

export function addDays(s: string, n: number): string {
  const d = parseIsoDate(s);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

/** Semanas del mes (lunes primero) con días de relleno de los meses vecinos. */
export function monthGrid(year: number, month: number): { date: string; inMonth: boolean }[][] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - offset);
  const weeks: { date: string; inMonth: boolean }[][] = [];
  const cur = new Date(start);
  do {
    const week = [];
    for (let i = 0; i < 7; i++) {
      week.push({ date: isoDate(cur), inMonth: cur.getMonth() === month });
      cur.setDate(cur.getDate() + 1);
    }
    weeks.push(week);
  } while (cur.getMonth() === month);
  return weeks;
}

/** Primer y último día visibles en la cuadrícula del mes (para pedir los plazos). */
export function gridRange(year: number, month: number): { from: string; to: string } {
  const g = monthGrid(year, month);
  return { from: g[0]![0]!.date, to: g[g.length - 1]![6]!.date };
}

export function monthLabel(year: number, month: number): string {
  const m = MONTHS[month]!;
  return `${m[0]!.toUpperCase()}${m.slice(1)} ${year}`;
}

/** «lunes, 14 de diciembre». */
export function longDate(s: string): string {
  const d = parseIsoDate(s);
  const day = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][
    d.getDay()
  ];
  return `${day}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

export type DeadlineStatus = 'done' | 'overdue' | 'today' | 'soon' | 'later';

/** Estado del plazo: «pronto» son los próximos 3 días. */
export function deadlineStatus(
  d: Pick<DeadlineRow, 'due_date' | 'done'>,
  today: string,
): DeadlineStatus {
  if (d.done) return 'done';
  if (d.due_date < today) return 'overdue';
  if (d.due_date === today) return 'today';
  if (d.due_date <= addDays(today, 3)) return 'soon';
  return 'later';
}

export const statusLabels: Record<DeadlineStatus, string> = {
  done: 'Hecho',
  overdue: 'Atrasado',
  today: 'Hoy',
  soon: 'Pronto',
  later: 'Pendiente',
};

/** Filtro por persona: 'all', 'none' (sin asignar) o el id de un miembro. */
export type PersonFilter = 'all' | 'none' | string;

export function filterByPerson<T extends Pick<DeadlineRow, 'assignee_id'>>(
  list: T[],
  person: PersonFilter,
): T[] {
  if (person === 'all') return list;
  if (person === 'none') return list.filter((d) => !d.assignee_id);
  return list.filter((d) => d.assignee_id === person);
}

export function groupByDate<T extends Pick<DeadlineRow, 'due_date'>>(list: T[]) {
  const map = new Map<string, T[]>();
  for (const d of list) map.set(d.due_date, [...(map.get(d.due_date) ?? []), d]);
  return map;
}

/** Pendientes atrasados y próximos (por fecha), para la lista «Lo próximo». */
export function upcoming<T extends Pick<DeadlineRow, 'due_date' | 'done'>>(
  list: T[],
  today: string,
  days = 14,
): T[] {
  const limit = addDays(today, days);
  return list
    .filter((d) => !d.done && d.due_date <= limit)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}

export type Person = { id: string; name: string; hex: string };

/** Personas del estudio con su color, para leyendas y filtros. */
export function people(
  members: Pick<BusinessMemberRow, 'user_id' | 'full_name' | 'email' | 'color'>[],
) {
  return members.map<Person>((m) => ({
    id: m.user_id,
    name: m.full_name || m.email?.split('@')[0] || 'Sin nombre',
    hex: memberColorHex(m.color),
  }));
}

export function personOf(list: Person[], id: string | null): Person | null {
  return id ? (list.find((p) => p.id === id) ?? null) : null;
}
