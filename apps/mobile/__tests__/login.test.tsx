import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import LoginScreen from '../app/(auth)/login';
import { ThemeProvider } from '@/theme';

const mockSignIn = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { signInWithPassword: (...args: unknown[]) => mockSignIn(...args) } },
}));
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

function renderLogin() {
  return render(
    <ThemeProvider forced="light">
      <LoginScreen />
    </ThemeProvider>,
  );
}

describe('LoginScreen', () => {
  beforeEach(() => mockSignIn.mockReset());

  it('muestra errores de validación sin llamar a Supabase', async () => {
    await renderLogin();
    await fireEvent.press(screen.getByText('Entrar'));
    expect(await screen.findByText('Escribe un email válido')).toBeTruthy();
    expect(screen.getByText('Escribe tu contraseña')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('inicia sesión con el email normalizado', async () => {
    mockSignIn.mockResolvedValue({ error: null });
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), ' Ana@Example.com ');
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'secreta123');
    await fireEvent.press(screen.getByText('Entrar'));
    await waitFor(() =>
      expect(mockSignIn).toHaveBeenCalledWith({ email: 'ana@example.com', password: 'secreta123' }),
    );
  });

  it('traduce el error de credenciales', async () => {
    mockSignIn.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'ana@example.com');
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'mala');
    await fireEvent.press(screen.getByText('Entrar'));
    expect(await screen.findByText('El email o la contraseña no son correctos.')).toBeTruthy();
  });
});
