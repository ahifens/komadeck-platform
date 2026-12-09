import { fireEvent, render, screen } from '@testing-library/react-native';
import { addDays, isoDate } from '@/features/calendar/logic';
import { ThemeProvider } from '@/theme';

const today = isoDate(new Date());
const mockDeadlines = [
  {
    id: 'd1',
    title: 'Entrega de portada',
    due_date: today,
    done: false,
    assignee_id: '00000000-0000-4000-8000-0000000000a1',
    client_id: null,
    notes: null,
  },
  {
    id: 'd2',
    title: 'Hornear tazas',
    due_date: addDays(today, 2),
    done: false,
    assignee_id: '00000000-0000-4000-8000-0000000000a2',
    client_id: null,
    notes: null,
  },
  {
    id: 'd3',
    title: 'Pedir papel',
    due_date: addDays(today, -1),
    done: false,
    assignee_id: '00000000-0000-4000-8000-0000000000a2',
    client_id: null,
    notes: null,
  },
];
const mockMembers = [
  {
    user_id: '00000000-0000-4000-8000-0000000000a1',
    full_name: 'Lucía',
    email: 'l@x.com',
    color: 'rosa',
    role: 'owner',
  },
  {
    user_id: '00000000-0000-4000-8000-0000000000a2',
    full_name: 'Nora',
    email: 'n@x.com',
    color: 'verde',
    role: 'member',
  },
];
const mockToggle = jest.fn();
const mockSave = jest.fn().mockResolvedValue(undefined);
jest.mock('@/providers/AuthProvider', () => ({
  useAuth: () => ({
    business: { id: 'b1' },
    session: { user: { id: '00000000-0000-4000-8000-0000000000a1' } },
    isManager: true,
  }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: () => mockBack() },
  Stack: { Screen: () => null },
}));
const mockQ = (data: unknown) => ({
  data,
  isPending: false,
  isError: false,
  isRefetching: false,
  refetch: jest.fn(),
});
jest.mock('@/api/calendar', () => ({
  useDeadlines: () => mockQ(mockDeadlines),
  useToggleDeadline: () => ({ mutate: mockToggle }),
  useSaveDeadline: () => ({ mutateAsync: mockSave, isPending: false }),
  useDeleteDeadline: () => ({ mutate: jest.fn(), isPending: false }),
}));
jest.mock('@/api/team', () => ({ useTeam: () => mockQ({ members: mockMembers }) }));
jest.mock('@/api/clients', () => ({ useClients: () => mockQ([]) }));

import CalendarScreen from '../app/(tabs)/calendar/index';
import { DeadlineEditor } from '@/features/calendar/DeadlineEditor';

const wrap = (ui: React.ReactElement) => render(<ThemeProvider forced="light">{ui}</ThemeProvider>);

describe('Calendario', () => {
  beforeEach(() => jest.clearAllMocks());

  it('muestra los plazos de hoy, lo próximo y filtra por persona', async () => {
    await wrap(<CalendarScreen />);
    expect(screen.getAllByText('Entrega de portada').length).toBeGreaterThan(0);
    expect(screen.getByText('Pedir papel')).toBeTruthy();
    expect(screen.getByText(/Atrasado/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Nora'));
    expect(screen.queryByText('Entrega de portada')).toBeNull();
    expect(screen.getByText('Hornear tazas')).toBeTruthy();
  });

  it('marca un plazo como hecho y abre el editor', async () => {
    await wrap(<CalendarScreen />);
    await fireEvent.press(screen.getAllByLabelText('Marcar Entrega de portada como hecho')[0]!);
    expect(mockToggle).toHaveBeenCalledWith({ id: 'd1', done: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Nuevo plazo' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/calendar/new', params: { date: today } });
  });

  it('el editor valida y guarda con la persona elegida', async () => {
    await wrap(<DeadlineEditor defaultDate={today} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar plazo' }));
    expect(screen.getByText('Mínimo 2 caracteres')).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText('Qué hay que entregar o hacer'),
      'Barnizar mesa',
    );
    await fireEvent.press(screen.getByLabelText('Nora'));
    await fireEvent.press(screen.getByLabelText('Mañana'));
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar plazo' }));
    expect(mockSave).toHaveBeenCalledWith({
      id: undefined,
      input: expect.objectContaining({
        title: 'Barnizar mesa',
        assignee_id: '00000000-0000-4000-8000-0000000000a2',
        due_date: addDays(today, 1),
      }),
    });
    expect(mockBack).toHaveBeenCalled();
  });
});
