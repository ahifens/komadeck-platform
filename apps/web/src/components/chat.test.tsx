import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatWidget } from './ChatWidget';

vi.mock('next/link', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let realtimeHandler: ((p: { new: unknown }) => void) | null = null;
const history = vi.fn();
const callFunction = vi.fn();
const fakeSb = {
  from: () => ({ select: () => ({ eq: () => ({ order: () => history() }) }) }),
  channel: () => ({
    on: (_e: string, _f: unknown, cb: (p: { new: unknown }) => void) => {
      realtimeHandler = cb;
      return { subscribe: () => ({}) };
    },
  }),
  removeChannel: vi.fn(),
};
vi.mock('@/lib/supabase-browser', () => ({
  browserSupabase: () => fakeSb,
  visitorToken: async () => 'visitor-token',
  callFunction: (...a: unknown[]) => callFunction(...a),
}));

const CONV = '10000000-0000-4000-8000-0000000000aa';

beforeEach(() => {
  localStorage.clear();
  callFunction.mockReset();
  history.mockReset();
  realtimeHandler = null;
  vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
});
afterEach(() => vi.restoreAllMocks());

describe('ChatWidget', () => {
  it('pide nombre, email y privacidad antes de empezar', async () => {
    const user = userEvent.setup();
    render(<ChatWidget businessSlug="lumen" businessName="Lumen" />);
    await user.click(screen.getByRole('button', { name: /Chatear/ }));
    expect(screen.getByRole('dialog', { name: 'Chat con Lumen' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Empezar chat' }));
    expect(screen.getByText('Escribe tu nombre')).toBeInTheDocument();
    expect(screen.getByText('Tienes que aceptar la política de privacidad')).toBeInTheDocument();
    expect(callFunction).not.toHaveBeenCalled();
  });

  it('abre la conversación, la guarda en el navegador y recibe respuestas en tiempo real', async () => {
    const user = userEvent.setup();
    callFunction.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ok: true, conversationId: CONV },
    });
    history.mockResolvedValue({
      data: [
        {
          id: 'm1',
          author: 'client',
          body: 'Hola, ¿hacéis baños?',
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      error: null,
    });
    render(<ChatWidget businessSlug="lumen" businessName="Lumen" />);
    await user.click(screen.getByRole('button', { name: /Chatear/ }));
    vi.mocked(Date.now).mockReturnValue(1_010_000);
    await user.type(screen.getByLabelText('Nombre'), 'Pau');
    await user.type(screen.getByLabelText('Email'), 'pau@example.com');
    await user.type(screen.getByLabelText('Mensaje'), 'Hola, ¿hacéis baños?');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Empezar chat' }));

    expect(callFunction).toHaveBeenCalledWith(
      'chat-start',
      'visitor-token',
      expect.objectContaining({ businessSlug: 'lumen', startedAt: 1_000_000, website_url: '' }),
    );
    expect(await screen.findByText('Hola, ¿hacéis baños?')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('komadeck:chat:lumen')!)).toEqual({
      conversationId: CONV,
      name: 'Pau',
    });

    act(() =>
      realtimeHandler!({
        new: {
          id: 'm2',
          author: 'business',
          body: '¡Sí! ¿Cuántos m²?',
          created_at: '2026-12-01T10:05:00Z',
        },
      }),
    );
    expect(await screen.findByText('¡Sí! ¿Cuántos m²?')).toBeInTheDocument();
  });

  it('al volver, recupera la conversación guardada y envía mensajes', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'komadeck:chat:lumen',
      JSON.stringify({ conversationId: CONV, name: 'Pau' }),
    );
    history.mockResolvedValue({
      data: [
        {
          id: 'm1',
          author: 'business',
          body: 'Te paso presupuesto',
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      error: null,
    });
    callFunction.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ok: true, messageId: 'm9' },
    });
    render(<ChatWidget businessSlug="lumen" businessName="Lumen" />);
    await user.click(screen.getByRole('button', { name: /Volver al chat/ }));
    expect(await screen.findByText('Te paso presupuesto')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Tu mensaje'), 'Genial, gracias{Enter}');
    expect(callFunction).toHaveBeenCalledWith('chat-send', 'visitor-token', {
      conversationId: CONV,
      body: 'Genial, gracias',
    });
    expect(await screen.findByText('Genial, gracias')).toBeInTheDocument();
    // Llega también por tiempo real con el mismo id: no se duplica.
    act(() =>
      realtimeHandler!({
        new: {
          id: 'm9',
          author: 'client',
          body: 'Genial, gracias',
          created_at: new Date().toISOString(),
        },
      }),
    );
    expect(screen.getAllByText('Genial, gracias')).toHaveLength(1);
  });

  it('muestra el error del servidor (límite de mensajes)', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'komadeck:chat:lumen',
      JSON.stringify({ conversationId: CONV, name: 'Pau' }),
    );
    history.mockResolvedValue({
      data: [{ id: 'm1', author: 'client', body: 'Hola', created_at: '2026-12-01T10:00:00Z' }],
      error: null,
    });
    callFunction.mockResolvedValueOnce({
      ok: false,
      status: 429,
      data: { error: 'Has enviado varios mensajes seguidos.' },
    });
    render(<ChatWidget businessSlug="lumen" businessName="Lumen" />);
    await user.click(screen.getByRole('button', { name: /Volver al chat/ }));
    await screen.findByText('Hola');
    await user.type(screen.getByLabelText('Tu mensaje'), 'otro{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Has enviado varios mensajes seguidos.',
    );
  });

  it('si el navegador perdió la sesión, vuelve a pedir los datos', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'komadeck:chat:lumen',
      JSON.stringify({ conversationId: CONV, name: 'Pau' }),
    );
    history.mockResolvedValue({ data: [], error: null });
    render(<ChatWidget businessSlug="lumen" businessName="Lumen" />);
    await user.click(screen.getByRole('button', { name: /Volver al chat/ }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Empezar chat' })).toBeInTheDocument(),
    );
    expect(localStorage.getItem('komadeck:chat:lumen')).toBeNull();
  });

  it('se cierra con Escape devolviendo el foco al botón', async () => {
    const user = userEvent.setup();
    render(<ChatWidget businessSlug="lumen" businessName="Lumen" />);
    const toggle = screen.getByRole('button', { name: /Chatear/ });
    await user.click(toggle);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(toggle).toHaveFocus();
  });
});
