import {
  addDays,
  deadlineStatus,
  filterByPerson,
  gridRange,
  groupByDate,
  longDate,
  monthGrid,
  monthLabel,
  people,
  upcoming,
} from '@/features/calendar/logic';

describe('calendario: lógica', () => {
  it('cuadrícula de diciembre de 2026 empieza en lunes 30 de noviembre', () => {
    const g = monthGrid(2026, 11);
    expect(g[0]![0]).toEqual({ date: '2026-11-30', inMonth: false });
    expect(g[0]![1]).toEqual({ date: '2026-12-01', inMonth: true });
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(gridRange(2026, 11)).toEqual({ from: '2026-11-30', to: '2027-01-03' });
    expect(monthLabel(2026, 11)).toBe('Diciembre 2026');
  });

  it('suma días cruzando meses y años', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(longDate('2026-12-14')).toBe('lunes, 14 de diciembre');
  });

  it('calcula el estado de cada plazo', () => {
    const today = '2026-12-09';
    expect(deadlineStatus({ due_date: '2026-12-01', done: true }, today)).toBe('done');
    expect(deadlineStatus({ due_date: '2026-12-08', done: false }, today)).toBe('overdue');
    expect(deadlineStatus({ due_date: today, done: false }, today)).toBe('today');
    expect(deadlineStatus({ due_date: '2026-12-12', done: false }, today)).toBe('soon');
    expect(deadlineStatus({ due_date: '2026-12-13', done: false }, today)).toBe('later');
  });

  const list = [
    { id: 'a', due_date: '2026-12-10', done: false, assignee_id: 'u1' },
    { id: 'b', due_date: '2026-12-08', done: false, assignee_id: 'u2' },
    { id: 'c', due_date: '2026-12-10', done: true, assignee_id: null },
    { id: 'd', due_date: '2027-02-01', done: false, assignee_id: 'u1' },
  ];

  it('filtra por persona y agrupa por día', () => {
    expect(filterByPerson(list, 'u1').map((d) => d.id)).toEqual(['a', 'd']);
    expect(filterByPerson(list, 'none').map((d) => d.id)).toEqual(['c']);
    expect(filterByPerson(list, 'all')).toHaveLength(4);
    expect(
      groupByDate(list)
        .get('2026-12-10')
        ?.map((d) => d.id),
    ).toEqual(['a', 'c']);
  });

  it('«Lo próximo» incluye atrasados, ordena por fecha y excluye hechos y lejanos', () => {
    expect(upcoming(list, '2026-12-09').map((d) => d.id)).toEqual(['b', 'a']);
  });

  it('da nombre y color a cada persona', () => {
    const p = people([
      { user_id: 'u1', full_name: 'Lucía', email: 'l@x.com', color: 'rosa' },
      { user_id: 'u2', full_name: null, email: 'nora@x.com', color: 'verde' },
    ]);
    expect(p).toEqual([
      { id: 'u1', name: 'Lucía', hex: '#FF2E93' },
      { id: 'u2', name: 'nora', hex: '#0F8A4F' },
    ]);
  });
});
