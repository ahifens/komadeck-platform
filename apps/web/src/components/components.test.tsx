import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ContactForm } from './ContactForm';
import { WorkGallery } from './WorkGallery';

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element, @typescript-eslint/no-explicit-any
  default: ({ fill: _f, priority: _p, ...props }: any) => <img {...props} />,
}));
vi.mock('next/link', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// jsdom no implementa <dialog>.showModal()
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

describe('ContactForm', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
  });
  afterEach(() => vi.restoreAllMocks());

  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText('Nombre'), 'Marta');
    await user.type(screen.getByLabelText('Email'), 'marta@example.com');
    await user.type(screen.getByLabelText('Mensaje'), 'Quiero reformar mi cocina en primavera.');
    await user.click(screen.getByRole('checkbox'));
  }

  it('valida en el cliente y marca los campos con error', async () => {
    const user = userEvent.setup();
    render(<ContactForm businessSlug="estudio-lumen-demo" businessName="Estudio Lumen" />);
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(screen.getByText('Escribe tu nombre')).toBeInTheDocument();
    expect(screen.getByText('Tienes que aceptar la política de privacidad')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Nombre')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('envía con campo trampa vacío y muestra confirmación', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    render(<ContactForm businessSlug="estudio-lumen-demo" businessName="Estudio Lumen" />);
    vi.mocked(Date.now).mockReturnValue(1_010_000);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByText('¡Mensaje enviado!')).toBeInTheDocument();
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body).toMatchObject({
      businessSlug: 'estudio-lumen-demo',
      email: 'marta@example.com',
      acceptPrivacy: true,
      website_url: '',
    });
    expect(body.startedAt).toBe(1_000_000);
  });

  it('muestra el error del servidor (límite de envíos)', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: 'Has enviado varios mensajes seguidos.' }), {
        status: 429,
      }),
    );
    render(<ContactForm businessSlug="x-demo" businessName="X" />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Has enviado varios mensajes seguidos.',
    );
  });

  it('pinta los errores por campo que devuelve el servidor (422)', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: 'Revisa los campos marcados',
          fieldErrors: { email: 'Email rechazado' },
        }),
        { status: 422 },
      ),
    );
    render(<ContactForm businessSlug="x-demo" businessName="X" />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    await waitFor(() => expect(screen.getByText('Email rechazado')).toBeInTheDocument());
  });

  it('avisa si no hay conexión', async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<ContactForm businessSlug="x-demo" businessName="X" />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/No hay conexión/);
  });
});

describe('WorkGallery (lightbox)', () => {
  const images = [
    { url: '/demo/a.jpg', width: 1600, height: 1200, alt: 'Cocina' },
    { url: '/demo/b.jpg', width: 1200, height: 1600, alt: 'Encimera' },
  ];

  it('abre, navega con flechas y cierra devolviendo el foco', async () => {
    const user = userEvent.setup();
    render(<WorkGallery images={images} title="Cocina abierta" />);
    const opener = screen.getByRole('button', { name: /Ampliar imagen 1 de 2/ });
    await user.click(opener);
    expect(screen.getByText('1 de 2')).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('2 de 2')).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('1 de 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Imagen anterior' }));
    expect(screen.getByText('2 de 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
