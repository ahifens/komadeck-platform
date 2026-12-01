import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';

const mockBusiness = {
  id: 'b1',
  slug: 'mi-negocio',
  name: 'Mi negocio',
  connected_networks: ['instagram'],
  social_links: {},
  is_demo: false,
};
jest.mock('@/providers/AuthProvider', () => ({
  useAuth: () => ({ business: mockBusiness, session: null }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn() },
  Stack: { Screen: () => null },
}));

const mockClients = jest.fn();
jest.mock('@/api/clients', () => ({ useClients: () => mockClients() }));
const mockWorks = jest.fn();
jest.mock('@/api/works', () => ({ useWorks: () => mockWorks() }));

import ClientsScreen from '../app/(tabs)/clients/index';
import WorksScreen from '../app/(tabs)/works/index';

const wrap = (ui: React.ReactElement) => render(<ThemeProvider forced="light">{ui}</ThemeProvider>);

const q = (over: object) => ({
  isPending: false,
  isError: false,
  isRefetching: false,
  refetch: jest.fn(),
  data: undefined,
  error: null,
  ...over,
});

describe('Clientes', () => {
  const data = [
    {
      id: '1',
      name: 'Marta Peña',
      email: 'marta@example.com',
      phone: null,
      status: 'new',
      origin: 'form',
      last_contact_at: null,
      created_at: '2026-11-30T10:00:00Z',
    },
    {
      id: '2',
      name: 'Jorge',
      email: null,
      phone: '622 333 444',
      status: 'client',
      origin: 'chat',
      last_contact_at: null,
      created_at: '2026-11-29T10:00:00Z',
    },
  ];

  it('muestra carga, error y vacío', async () => {
    mockClients.mockReturnValue(q({ isPending: true }));
    const { unmount } = await wrap(<ClientsScreen />);
    expect(screen.getByText('Cargando clientes…')).toBeTruthy();
    await unmount();
    mockClients.mockReturnValue(q({ isError: true, error: { message: 'Network request failed' } }));
    const r2 = await wrap(<ClientsScreen />);
    expect(screen.getByText(/No hay conexión/)).toBeTruthy();
    await r2.unmount();
    mockClients.mockReturnValue(q({ data: [] }));
    await wrap(<ClientsScreen />);
    expect(screen.getByText('Aún no tienes clientes')).toBeTruthy();
  });

  it('busca y filtra por estado', async () => {
    mockClients.mockReturnValue(q({ data }));
    await wrap(<ClientsScreen />);
    expect(screen.getByText('Marta Peña')).toBeTruthy();
    expect(screen.getByText('Jorge')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Buscar'), 'pena');
    expect(screen.queryByText('Jorge')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Buscar'), '');
    await fireEvent.press(screen.getByText('Cliente (1)'));
    expect(screen.queryByText('Marta Peña')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Abrir ficha de Jorge'));
    expect(mockPush).toHaveBeenCalledWith('/clients/2');
  });
});

describe('Trabajos', () => {
  it('estado vacío y botón principal', async () => {
    mockWorks.mockReturnValue(q({ data: [] }));
    await wrap(<WorksScreen />);
    expect(screen.getByText('Sube tu primer trabajo')).toBeTruthy();
    await fireEvent.press(screen.getByText('Subir trabajo'));
    expect(mockPush).toHaveBeenCalledWith('/works/new');
  });

  it('lista con estado de publicación y redes', async () => {
    mockWorks.mockReturnValue(
      q({
        data: [
          {
            id: 'w1',
            title: 'Mesa de nogal',
            category: 'Mobiliario',
            published: false,
            images: [],
            social: [{ id: 's1', network: 'instagram', status: 'error' }],
          },
        ],
      }),
    );
    await wrap(<WorksScreen />);
    expect(screen.getByText('Mesa de nogal')).toBeTruthy();
    expect(screen.getByText('Borrador')).toBeTruthy();
    expect(screen.getByLabelText('Instagram: Error')).toBeTruthy();
  });
});
