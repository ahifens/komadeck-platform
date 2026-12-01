import {
  fitWithin,
  move,
  planImageChanges,
  storagePath,
  uniqueSlug,
  type DraftImage,
} from '@/features/works/logic';
import { countByStatus, filterClients, relativeTime } from '@/features/clients/logic';

describe('fotos', () => {
  it('reduce al lado largo máximo sin ampliar', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1536, height: 2048 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('genera rutas dentro de la carpeta del negocio (requisito de la RLS)', () => {
    expect(storagePath('biz', 'work', 'file')).toBe('biz/work/file.jpg');
  });

  it('reordena', () => {
    expect(move(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });

  it('planifica subidas, borrados y cambios de orden', () => {
    const saved = [
      { id: 'i1', storage_path: 'b/w/1.jpg', position: 0 },
      { id: 'i2', storage_path: 'b/w/2.jpg', position: 1 },
      { id: 'i3', storage_path: 'b/w/3.jpg', position: 2 },
    ];
    const existing = (id: string): DraftImage => ({
      kind: 'existing',
      id,
      storage_path: '',
      width: null,
      height: null,
      alt: null,
    });
    const draft: DraftImage[] = [
      existing('i3'),
      { kind: 'new', key: 'n1', localUri: 'file://n1.jpg', width: 4000, height: 3000 },
      existing('i1'),
    ];
    const plan = planImageChanges(saved, draft);
    expect(plan.deletes.map((d) => d.id)).toEqual(['i2']);
    expect(plan.uploads.map((u) => [u.image.key, u.position])).toEqual([['n1', 1]]);
    expect(plan.positionUpdates).toEqual([
      { id: 'i3', position: 0 },
      { id: 'i1', position: 2 },
    ]);
  });

  it('un trabajo nuevo solo sube', () => {
    const plan = planImageChanges(
      [],
      [{ kind: 'new', key: 'a', localUri: 'x', width: 1, height: 1 }],
    );
    expect(plan).toEqual({
      deletes: [],
      positionUpdates: [],
      uploads: [expect.objectContaining({ position: 0 })],
    });
  });
});

describe('slug de trabajos', () => {
  it('evita duplicados dentro del negocio', () => {
    expect(uniqueSlug('Mesa de nogal', [])).toBe('mesa-de-nogal');
    expect(uniqueSlug('Mesa de nogal', ['mesa-de-nogal', 'mesa-de-nogal-2'])).toBe(
      'mesa-de-nogal-3',
    );
    expect(uniqueSlug('¡¡!!', [])).toBe('trabajo');
  });
});

describe('clientes', () => {
  const clients = [
    {
      name: 'Marta Peña',
      email: 'marta@example.com',
      phone: '+34 611 111 111',
      status: 'new' as const,
    },
    { name: 'Jorge', email: null, phone: '622 333 444', status: 'quote_sent' as const },
    { name: 'Ane', email: 'ane@example.com', phone: null, status: 'client' as const },
  ];

  it('busca sin tildes por nombre, email o teléfono', () => {
    expect(filterClients(clients, { query: 'pena', status: 'all' }).map((c) => c.name)).toEqual([
      'Marta Peña',
    ]);
    expect(filterClients(clients, { query: 'ANE@', status: 'all' }).map((c) => c.name)).toEqual([
      'Ane',
    ]);
    expect(filterClients(clients, { query: '333 4', status: 'all' }).map((c) => c.name)).toEqual([
      'Jorge',
    ]);
    expect(filterClients(clients, { query: '', status: 'all' })).toHaveLength(3);
  });

  it('filtra por estado y cuenta', () => {
    expect(filterClients(clients, { query: '', status: 'client' }).map((c) => c.name)).toEqual([
      'Ane',
    ]);
    expect(countByStatus(clients)).toEqual({
      all: 3,
      new: 1,
      in_conversation: 0,
      quote_sent: 1,
      client: 1,
      lost: 0,
    });
  });

  it('fechas relativas en español', () => {
    const now = new Date('2026-12-01T12:00:00Z').getTime();
    expect(relativeTime('2026-12-01T11:58:00Z', now)).toBe('hace 2 min');
    expect(relativeTime('2026-12-01T09:00:00Z', now)).toBe('hace 3 h');
    expect(relativeTime('2026-11-30T10:00:00Z', now)).toBe('ayer');
    expect(relativeTime(null, now)).toBe('');
  });
});
