import { fireEvent, render, screen } from '@testing-library/react-native';
import {
  conversationFromNotification,
  filterInbox,
  inboxCounts,
  initials,
  type InboxItem,
} from '@/features/messages/logic';
import { ThemeProvider } from '@/theme';

jest.mock('@/providers/AuthProvider', () => ({ useAuth: () => ({ business: { id: 'b1' } }) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a) },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: 'conv-1' }),
}));
const mockInbox = jest.fn();
const mockConversation = jest.fn();
const mockSend = jest.fn();
const mockMarkRead = jest.fn();
jest.mock('@/api/messages', () => ({
  useInbox: () => mockInbox(),
  useConversation: () => mockConversation(),
  useSendMessage: () => ({ mutateAsync: mockSend, isPending: false }),
  useMarkRead: () => ({ mutate: mockMarkRead }),
}));

const mockSuggest = jest.fn();
jest.mock('@/api/ai', () => ({ useSuggestReply: () => mockSuggest() }));

import InboxScreen from '../app/(tabs)/messages/index';
import ConversationScreen from '../app/(tabs)/messages/[id]';

const conv = (over: Partial<InboxItem>): InboxItem =>
  ({
    id: 'c',
    business_id: 'b1',
    client_id: 'cl',
    channel: 'chat',
    subject: null,
    visitor_id: null,
    reply_token: 't',
    last_message_at: '2026-12-01T10:00:00Z',
    last_message_preview: 'Hola',
    unread_count: 0,
    created_at: '2026-12-01T10:00:00Z',
    client: { id: 'cl', name: 'Marta Peña', email: 'marta@example.com' },
    ...over,
  }) as InboxItem;

const q = (over: object) => ({
  isPending: false,
  isError: false,
  isRefetching: false,
  refetch: jest.fn(),
  error: null,
  ...over,
});
const wrap = (ui: React.ReactElement) => render(<ThemeProvider forced="light">{ui}</ThemeProvider>);

describe('lógica de la bandeja', () => {
  const items = [
    conv({ id: 'a', channel: 'chat', unread_count: 2, last_message_at: '2026-12-01T09:00:00Z' }),
    conv({ id: 'b', channel: 'email', unread_count: 0, last_message_at: '2026-12-01T11:00:00Z' }),
    conv({ id: 'c', channel: 'email', unread_count: 1, last_message_at: '2026-12-01T10:00:00Z' }),
  ];
  it('filtra por no leídos y canal, ordenado por el último mensaje', () => {
    expect(filterInbox(items, { unreadOnly: false, channel: 'all' }).map((c) => c.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
    expect(filterInbox(items, { unreadOnly: true, channel: 'all' }).map((c) => c.id)).toEqual([
      'c',
      'a',
    ]);
    expect(filterInbox(items, { unreadOnly: true, channel: 'email' }).map((c) => c.id)).toEqual([
      'c',
    ]);
    expect(inboxCounts(items)).toEqual({ all: 3, unread: 2, chat: 1, email: 2 });
  });
  it('iniciales y datos de notificación', () => {
    expect(initials('Marta Peña García')).toBe('MG');
    expect(initials('ane')).toBe('A');
    expect(
      conversationFromNotification({ conversationId: '10000000-0000-4000-8000-000000000001' }),
    ).toBe('10000000-0000-4000-8000-000000000001');
    expect(conversationFromNotification({ conversationId: '../../hack' })).toBeNull();
    expect(conversationFromNotification(null)).toBeNull();
  });
});

describe('Bandeja', () => {
  it('estado vacío', async () => {
    mockInbox.mockReturnValue(q({ data: [] }));
    await wrap(<InboxScreen />);
    expect(screen.getByText('Aún no tienes mensajes')).toBeTruthy();
  });

  it('filtra por no leídos y abre la conversación', async () => {
    mockInbox.mockReturnValue(
      q({
        data: [
          conv({ id: '1', unread_count: 3, client: { id: 'x', name: 'Marta', email: null } }),
          conv({ id: '2', channel: 'email', client: { id: 'y', name: 'Jorge', email: 'j@x.com' } }),
        ],
      }),
    );
    await wrap(<InboxScreen />);
    expect(screen.getByLabelText('Marta, chat, 3 sin leer')).toBeTruthy();
    await fireEvent.press(screen.getByText('No leídos (1)'));
    expect(screen.queryByText('Jorge')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Marta, chat, 3 sin leer'));
    expect(mockPush).toHaveBeenCalledWith('/messages/1');
  });
});

describe('Conversación', () => {
  const detail = (channel: 'chat' | 'email', unread = 0) => ({
    conversation: { id: 'conv-1', channel, subject: 'Reforma', unread_count: unread },
    client: { id: 'cl', name: 'Marta', email: 'marta@example.com' },
    messages: [
      {
        id: 'm1',
        author: 'client',
        body: '¿Hacéis baños?',
        created_at: '2026-12-01T10:00:00Z',
        delivery_status: null,
      },
      {
        id: 'm2',
        author: 'business',
        body: 'Sí',
        created_at: '2026-12-01T10:05:00Z',
        delivery_status: 'failed',
        delivery_error: 'Resend está en modo de pruebas',
      },
    ],
  });

  beforeEach(() => {
    mockSend.mockReset();
    mockMarkRead.mockReset();
    mockSuggest.mockReturnValue({ mutate: jest.fn(), isPending: false, data: undefined });
  });

  it('la respuesta sugerida por Claude va al cuadro de texto (no se envía sola)', async () => {
    mockConversation.mockReturnValue(q({ data: detail('chat') }));
    const mutate = jest.fn(
      (_id: string, opts: { onSuccess: (r: { reply: string; missingInfo: string[] }) => void }) =>
        opts.onSuccess({
          reply: '¡Sí! ¿Cuántos m² tiene? Te digo [precio].',
          missingInfo: ['precio'],
        }),
    );
    mockSuggest.mockReturnValue({
      mutate,
      isPending: false,
      data: { reply: 'x', missingInfo: ['precio'] },
    });
    await wrap(<ConversationScreen />);
    await fireEvent.press(screen.getByLabelText('Sugerir respuesta con Claude'));
    expect(mutate).toHaveBeenCalledWith('conv-1', expect.anything());
    expect(screen.getByLabelText('Tu respuesta').props.value).toBe(
      '¡Sí! ¿Cuántos m² tiene? Te digo [precio].',
    );
    expect(screen.getByText('Completa antes de enviar: precio.')).toBeTruthy();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('marca como leída al abrir y muestra el estado de entrega de los correos', async () => {
    mockConversation.mockReturnValue(q({ data: detail('email', 2) }));
    await wrap(<ConversationScreen />);
    expect(mockMarkRead).toHaveBeenCalledWith('conv-1');
    expect(screen.getByText(/No se pudo enviar/)).toBeTruthy();
    expect(screen.getByText('Resend está en modo de pruebas')).toBeTruthy();
  });

  it('envía la respuesta y avisa si el correo quedó en modo simulado', async () => {
    mockConversation.mockReturnValue(q({ data: detail('email') }));
    mockSend.mockResolvedValue({ delivery: 'simulated' });
    await wrap(<ConversationScreen />);
    expect(mockMarkRead).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Tu respuesta'), '  Te llamo mañana  ');
    await fireEvent.press(screen.getByLabelText('Enviar correo'));
    expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ body: 'Te llamo mañana' }));
    expect(await screen.findByText(/Modo simulado/)).toBeTruthy();
  });
});
