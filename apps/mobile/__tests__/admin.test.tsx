import { Alert, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { clock, isUnlocked, minutesLeft, onlyDigits } from '@/features/admin/logic';
import { ThemeProvider } from '@/theme';

const mockStatus = jest.fn();
const mockUnlock = jest.fn();
const mockSetPin = jest.fn();
const mockLock = jest.fn();
const mockSignOut = jest.fn();
const mockAuth = jest.fn();
jest.mock('@/providers/AuthProvider', () => ({ useAuth: () => mockAuth() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));
jest.mock('@/api/admin', () => ({
  useAdminStatus: () => mockStatus(),
  useUnlockAdmin: () => ({ mutateAsync: mockUnlock, isPending: false }),
  useSetAdminPin: () => ({ mutateAsync: mockSetPin, isPending: false }),
  useLockAdmin: () => ({ mutate: mockLock, isPending: false }),
}));

import { AdminGate } from '@/features/admin/AdminGate';

const status = (over: object) => ({
  isPending: false,
  isError: false,
  data: { hasPin: true, unlockedUntil: null, lockedUntil: null, canReset: false, ...over },
});
const wrap = () =>
  render(
    <ThemeProvider forced="light">
      <AdminGate title="Perfil del negocio">
        <Text>Contenido secreto</Text>
      </AdminGate>
    </ThemeProvider>,
  );

describe('panel de administración: lógica', () => {
  it('calcula minutos, desbloqueo y limpia el PIN', () => {
    const now = Date.parse('2026-12-09T10:00:00Z');
    expect(minutesLeft('2026-12-09T10:09:01Z', now)).toBe(10);
    expect(minutesLeft(null, now)).toBe(0);
    expect(isUnlocked('2026-12-09T10:00:01Z', now)).toBe(true);
    expect(isUnlocked('2026-12-09T09:59:59Z', now)).toBe(false);
    expect(onlyDigits('12 3a4567')).toBe('123456');
    expect(clock('2026-12-09T10:05:00')).toBe('10:05');
  });
});

describe('AdminGate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockReturnValue({ isManager: true, signOut: mockSignOut });
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  it('un empleado no ve la puerta (sus pantallas ya limitan lo que puede hacer)', async () => {
    mockAuth.mockReturnValue({ isManager: false, signOut: mockSignOut });
    await wrap();
    expect(screen.getByText('Contenido secreto')).toBeTruthy();
  });

  it('bloqueado: oculta el contenido y lo enseña con el PIN correcto', async () => {
    mockStatus.mockReturnValue(status({}));
    mockUnlock.mockResolvedValueOnce({
      ok: false,
      message: 'PIN incorrecto. Te quedan 4 intentos',
    });
    await wrap();
    expect(screen.queryByText('Contenido secreto')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Desbloquear' }));
    expect(screen.getByText('Escribe los 6 números de tu PIN')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('PIN'), '730194');
    await fireEvent.press(screen.getByRole('button', { name: 'Desbloquear' }));
    expect(mockUnlock).toHaveBeenCalledWith('730194');
    expect(await screen.findByText('PIN incorrecto. Te quedan 4 intentos')).toBeTruthy();
  });

  it('desbloqueado: enseña el contenido, el tiempo que queda y permite bloquear', async () => {
    mockStatus.mockReturnValue(
      status({ unlockedUntil: new Date(Date.now() + 5 * 60000).toISOString() }),
    );
    await wrap();
    expect(screen.getByText('Contenido secreto')).toBeTruthy();
    expect(screen.getByText(/se bloquea en 5 min/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Bloquear' }));
    expect(mockLock).toHaveBeenCalled();
  });

  it('sin PIN: obliga a crear uno y rechaza los fáciles', async () => {
    mockStatus.mockReturnValue(status({ hasPin: false }));
    mockSetPin.mockResolvedValue({ ok: true, message: 'PIN guardado' });
    await wrap();
    expect(screen.getByText('Crea tu PIN de administración')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('PIN nuevo (6 números)'), '123456');
    await fireEvent.changeText(screen.getByLabelText('Repite el PIN'), '123456');
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar PIN' }));
    expect(screen.getByText(/muy fácil de adivinar/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('PIN nuevo (6 números)'), '730194');
    await fireEvent.changeText(screen.getByLabelText('Repite el PIN'), '730195');
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar PIN' }));
    expect(screen.getByText('Los dos PIN no coinciden')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Repite el PIN'), '730194');
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar PIN' }));
    expect(mockSetPin).toHaveBeenCalledWith({ pin: '730194', current: undefined });
  });

  it('tras 5 fallos avisa de la hora y el olvido pide volver a entrar', async () => {
    mockStatus.mockReturnValue(status({ lockedUntil: '2026-12-09T10:15:00' }));
    await wrap();
    expect(screen.getByText('Demasiados intentos. Vuelve a probar a las 10:15.')).toBeTruthy();
    expect(screen.queryByLabelText('PIN')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '¿Has olvidado el PIN?' }));
    expect(Alert.alert).toHaveBeenCalledWith(
      '¿Has olvidado el PIN?',
      expect.stringMatching(/código de dos pasos/),
      expect.anything(),
    );
  });

  it('justo después del código de dos pasos se puede crear un PIN nuevo', async () => {
    mockStatus.mockReturnValue(status({ canReset: true }));
    await wrap();
    await fireEvent.press(screen.getByRole('button', { name: '¿Has olvidado el PIN?' }));
    expect(screen.getByText('Crea tu PIN de administración')).toBeTruthy();
  });
});
