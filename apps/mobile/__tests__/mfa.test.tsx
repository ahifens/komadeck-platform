import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';

const mockMfa = {
  listFactors: jest.fn(),
  enroll: jest.fn(),
  unenroll: jest.fn(),
  challengeAndVerify: jest.fn(),
};
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      get mfa() {
        return mockMfa;
      },
    },
  },
}));
jest.mock('react-native-svg', () => ({ SvgXml: () => null }));

import { MfaEnroll } from '@/features/mfa/MfaEnroll';
import { MfaVerify } from '@/features/mfa/MfaVerify';

const wrap = (ui: React.ReactElement) => render(<ThemeProvider forced="light">{ui}</ThemeProvider>);

describe('Verificación en dos pasos', () => {
  beforeEach(() => jest.clearAllMocks());

  it('activa la app de códigos: limpia intentos a medias, enseña la clave y verifica', async () => {
    mockMfa.listFactors.mockResolvedValue({
      data: { all: [{ id: 'old', status: 'unverified' }], totp: [] },
      error: null,
    });
    mockMfa.unenroll.mockResolvedValue({ error: null });
    mockMfa.enroll.mockResolvedValue({
      data: {
        id: 'f1',
        totp: {
          qr_code: 'data:image/svg+xml;utf-8,<svg/>',
          secret: 'ABCDEFGHIJKL',
          uri: 'otpauth://x',
        },
      },
      error: null,
    });
    mockMfa.challengeAndVerify.mockResolvedValueOnce({ error: { message: 'Invalid' } });
    mockMfa.challengeAndVerify.mockResolvedValueOnce({ error: null });
    const onDone = jest.fn();
    await wrap(<MfaEnroll friendlyName="Móvil" onDone={onDone} />);
    expect(await screen.findByText('ABCD EFGH IJKL')).toBeTruthy();
    expect(mockMfa.unenroll).toHaveBeenCalledWith({ factorId: 'old' });

    await fireEvent.press(screen.getByRole('button', { name: 'Activar' }));
    expect(screen.getByText('Escribe los 6 números que te muestra la app')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Código'), '123 456');
    await fireEvent.press(screen.getByRole('button', { name: 'Activar' }));
    expect(await screen.findByText(/no es correcto/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Activar' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(mockMfa.challengeAndVerify).toHaveBeenLastCalledWith({ factorId: 'f1', code: '123456' });
  });

  it('pide el código en cada inicio de sesión', async () => {
    mockMfa.listFactors.mockResolvedValue({ data: { all: [], totp: [{ id: 'f9' }] }, error: null });
    mockMfa.challengeAndVerify.mockResolvedValue({ error: null });
    const onDone = jest.fn();
    await wrap(<MfaVerify onDone={onDone} />);
    await waitFor(() => expect(mockMfa.listFactors).toHaveBeenCalled());
    await fireEvent.changeText(screen.getByLabelText('Código de 6 números'), '654321');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(mockMfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f9', code: '654321' });
  });
});
