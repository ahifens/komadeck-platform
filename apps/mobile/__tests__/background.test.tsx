import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';

const mockBusiness = {
  id: 'b1',
  name: 'Estudio Lumen',
  sector: 'Ilustración',
  city: 'Valencia',
  background_preset: 'claro',
  background_url: null as string | null,
};
jest.mock('@/providers/AuthProvider', () => ({
  useAuth: () => ({ business: mockBusiness, isManager: true }),
}));
// Panel de administración ya desbloqueado (el PIN se prueba en admin.test.tsx).
jest.mock('@/api/admin', () => {
  const m = () => ({ mutate: jest.fn(), mutateAsync: jest.fn(), isPending: false });
  return {
    useAdminStatus: () => ({
      isPending: false,
      isError: false,
      data: {
        hasPin: true,
        unlockedUntil: '2999-01-01T00:00:00Z',
        lockedUntil: null,
        canReset: false,
      },
    }),
    useUnlockAdmin: m,
    useSetAdminPin: m,
    useLockAdmin: m,
  };
});
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }));
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
  Stack: { Screen: () => null },
}));
const mockUpdate = jest.fn().mockResolvedValue(undefined);
const mockIdle = { mutate: jest.fn(), isPending: false };
jest.mock('@/api/business', () => ({
  useUpdateBusiness: () => ({ mutateAsync: mockUpdate, isPending: false }),
  useUploadBrandImage: () => mockIdle,
  useRemoveBackgroundImage: () => mockIdle,
}));

import BackgroundScreen from '../app/(tabs)/settings/background';

const wrap = () =>
  render(
    <ThemeProvider forced="light">
      <BackgroundScreen />
    </ThemeProvider>,
  );

describe('Fondo de tu página', () => {
  beforeEach(() => jest.clearAllMocks());

  it('muestra los colores y guarda el elegido', async () => {
    await wrap();
    expect(screen.getByLabelText('Fondo Claro')).toBeSelected();
    expect(screen.getByRole('button', { name: 'Guardar fondo' })).toBeDisabled();
    await fireEvent.press(screen.getByLabelText('Fondo Papel'));
    expect(screen.getByLabelText('Fondo Papel')).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar fondo' }));
    await screen.findByText('Estudio Lumen');
    expect(mockUpdate).toHaveBeenCalledWith({ background_preset: 'papel' });
  });

  it('sin imagen propia ofrece subir una', async () => {
    await wrap();
    expect(screen.getByRole('button', { name: 'Subir imagen' })).toBeTruthy();
    expect(screen.queryByLabelText('Fondo con tu imagen')).toBeNull();
  });

  it('con imagen propia permite elegirla o quitarla', async () => {
    mockBusiness.background_preset = 'imagen';
    mockBusiness.background_url = 'b1/background-uuid.jpg';
    await wrap();
    expect(screen.getByLabelText('Fondo con tu imagen')).toBeSelected();
    expect(screen.getByRole('button', { name: 'Quitar imagen' })).toBeTruthy();
    mockBusiness.background_preset = 'claro';
    mockBusiness.background_url = null;
  });
});
