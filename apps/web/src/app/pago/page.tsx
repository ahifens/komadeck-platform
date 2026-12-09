import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui';

// Vuelta desde Stripe: pago de una señal (cliente) o alta de la cuenta (profesional).
export const metadata: Metadata = {
  title: 'Pago',
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ estado?: string; negocio?: string }> };

const MESSAGES: Record<string, { title: string; body: string; icon: string }> = {
  ok: {
    icon: '✓',
    title: '¡Pago recibido!',
    body: 'Gracias. Tu señal está pagada y el profesional ya lo puede ver en su app. Stripe te enviará el recibo por correo.',
  },
  cancelado: {
    icon: '↩',
    title: 'No se ha hecho ningún cargo',
    body: 'Has salido del pago antes de terminar. Puedes volver a abrir el enlace que te enviaron mientras siga activo (24 horas).',
  },
  'stripe-listo': {
    icon: '✓',
    title: 'Datos enviados a Stripe',
    body: 'Vuelve a la app de KomaDeck: en Ajustes › Facturación y cobros verás si tu cuenta ya puede cobrar. A veces Stripe tarda unos minutos en revisarla.',
  },
  'stripe-reintentar': {
    icon: '↻',
    title: 'El enlace de Stripe ha caducado',
    body: 'Vuelve a la app de KomaDeck y pulsa otra vez «Terminar el alta en Stripe».',
  },
};

export default async function PaymentPage({ searchParams }: Props) {
  const { estado, negocio } = await searchParams;
  const m = MESSAGES[estado ?? ''] ?? {
    icon: '?',
    title: 'Página de pagos',
    body: 'Aquí vuelves después de pagar una señal con Stripe.',
  };
  const slug = negocio && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(negocio) ? negocio : null;
  return (
    <section className="container-koma py-24 text-center" data-testid="payment-result">
      <p aria-hidden="true" className="font-display text-6xl font-bold text-koma-pink-text">
        {m.icon}
      </p>
      <h1 className="mt-4 text-3xl font-bold">{m.title}</h1>
      <p className="mx-auto mt-2 max-w-xl text-koma-ink-muted">{m.body}</p>
      {slug && (estado === 'ok' || estado === 'cancelado') ? (
        <ButtonLink href={`/${slug}`} variant="primary" className="mt-8">
          Volver a la página del profesional
        </ButtonLink>
      ) : (
        <p className="mt-8">
          <Link href="/" className="underline">
            Ir a KomaDeck
          </Link>
        </p>
      )}
    </section>
  );
}
