import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';

jest.mock('@/providers/AuthProvider', () => ({
  useAuth: () => ({
    session: { user: { id: 'u9', email: 'invitado@demo.komadeck.app' } },
    signOut: jest.fn(),
    refreshBusiness: jest.fn(),
  }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockInvitations = jest.fn();
const mockAccept = jest.fn();
jest.mock('@/api/team', () => ({
  useMyInvitations: () => mockInvitations(),
  useAcceptInvitation: () => ({ mutate: mockAccept, isPending: false, variables: undefined }),
}));

import OnboardingScreen from '../app/(onboarding)/index';

const wrap = () =>
  render(
    <ThemeProvider forced="light">
      <OnboardingScreen />
    </ThemeProvider>,
  );

describe('alta con invitación', () => {
  it('ofrece unirse a la empresa que le ha invitado', async () => {
    mockInvitations.mockReturnValue({
      isPending: false,
      data: [
        {
          id: 'inv1',
          business_id: 'b1',
          business_name: 'Estudio Lumen (demo)',
          role: 'member',
          invited_by_name: 'Lucía Demo',
          expires_at: '',
        },
      ],
    });
    await wrap();
    expect(screen.getByText('Estudio Lumen (demo)')).toBeTruthy();
    expect(screen.getByText('Lucía Demo te invita como empleado.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Unirme'));
    expect(mockAccept).toHaveBeenCalledWith('inv1', expect.anything());
  });

  it('puede preferir crear su propio negocio', async () => {
    mockInvitations.mockReturnValue({
      isPending: false,
      data: [
        {
          id: 'inv1',
          business_id: 'b1',
          business_name: 'Lumen',
          role: 'member',
          invited_by_name: null,
          expires_at: '',
        },
      ],
    });
    await wrap();
    await fireEvent.press(screen.getByText('No, quiero crear mi propio negocio'));
    expect(screen.getByText('Tu negocio')).toBeTruthy();
  });

  it('sin invitaciones va directo al asistente', async () => {
    mockInvitations.mockReturnValue({ isPending: false, data: [] });
    await wrap();
    expect(screen.getByText('Tu negocio')).toBeTruthy();
  });
});
