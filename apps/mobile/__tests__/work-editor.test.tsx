import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';

jest.mock('@/providers/AuthProvider', () => ({
  useAuth: () => ({ business: { id: 'b1', connected_networks: ['instagram'] } }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }));
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
const mockSave = jest.fn();
jest.mock('@/api/works', () => ({
  useWorks: () => ({ data: [] }),
  useSaveWork: () => ({ mutateAsync: mockSave, isPending: false }),
  useDeleteWork: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));
const mockSuggest = jest.fn();
jest.mock('@/api/ai', () => ({ useSuggestSocial: () => mockSuggest() }));
const mockPublish = jest.fn();
jest.mock('@/api/social', () => ({
  usePublishToSocial: () => ({ mutate: mockPublish, isPending: false }),
}));

import { WorkEditor } from '@/features/works/WorkEditor';

const wrap = (ui: React.ReactElement) => render(<ThemeProvider forced="light">{ui}</ThemeProvider>);

describe('WorkEditor', () => {
  it('pide título antes de sugerir y deja elegir una propuesta de Claude', async () => {
    const mutate = jest.fn();
    const reset = jest.fn();
    mockSuggest.mockReturnValue({ mutate, reset, isPending: false, error: null, data: undefined });
    const { rerender } = await wrap(<WorkEditor />);
    await fireEvent.press(screen.getByText('✨ Sugerir texto con Claude'));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe primero un título')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Título'), 'Cocina abierta');
    await fireEvent.press(screen.getByText('✨ Sugerir texto con Claude'));
    expect(mutate).toHaveBeenCalledWith({
      title: 'Cocina abierta',
      description: undefined,
      category: undefined,
    });

    mockSuggest.mockReturnValue({
      mutate,
      reset,
      isPending: false,
      error: null,
      data: {
        variants: [
          { tone: 'cercano', text: '¡Nueva cocina! #valencia' },
          { tone: 'breve', text: 'Cocina ✨' },
        ],
      },
    });
    await rerender(
      <ThemeProvider forced="light">
        <WorkEditor />
      </ThemeProvider>,
    );
    expect(screen.getByText('Propuesta cercano')).toBeTruthy();
    await fireEvent.press(screen.getAllByText('Usar este texto')[0]!);
    expect(screen.getByLabelText('Texto para redes (opcional)').props.value).toBe(
      '¡Nueva cocina! #valencia',
    );
    expect(reset).toHaveBeenCalled();
  });

  it('exige una foto para publicar', async () => {
    mockSuggest.mockReturnValue({
      mutate: jest.fn(),
      reset: jest.fn(),
      isPending: false,
      error: null,
    });
    await wrap(<WorkEditor />);
    await fireEvent.changeText(screen.getByLabelText('Título'), 'Cocina abierta');
    await fireEvent.press(screen.getByText('Guardar'));
    expect(screen.getByText('Añade al menos una foto para publicarlo.')).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('ofrece reintentar las redes que fallaron', async () => {
    mockSuggest.mockReturnValue({
      mutate: jest.fn(),
      reset: jest.fn(),
      isPending: false,
      error: null,
    });
    const existing = {
      id: 'w1',
      title: 'Mesa',
      description: null,
      category: null,
      published: true,
      publish_to_social: true,
      social_text: null,
      images: [],
      social: [
        { id: 's1', network: 'instagram', status: 'error', error: 'Token caducado', url: null },
        {
          id: 's2',
          network: 'facebook',
          status: 'published',
          error: null,
          url: 'https://fb.com/p',
        },
      ],
    } as never;
    await wrap(<WorkEditor existing={existing} />);
    expect(screen.getByText('Token caducado')).toBeTruthy();
    await fireEvent.press(screen.getByText('Reintentar las que fallaron'));
    expect(mockPublish).toHaveBeenCalledWith(
      { workId: 'w1', retry: ['instagram'] },
      expect.anything(),
    );
  });
});
