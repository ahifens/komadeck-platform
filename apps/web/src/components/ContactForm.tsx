'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { contactFormSchema, HONEYPOT_FIELD } from '@komadeck/shared/schemas';
import { contactEndpoint, env } from '@/lib/env';
import { buttonClass } from './ui';

type Status =
  { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string };
type Errors = Partial<Record<'name' | 'email' | 'phone' | 'message' | 'acceptPrivacy', string>>;

export function ContactForm({
  businessSlug,
  businessName,
}: {
  businessSlug: string;
  businessName: string;
}) {
  const id = useId();
  const startedAt = useRef<number>(0);
  const successRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  useEffect(() => {
    if (status.kind === 'sent') successRef.current?.focus();
  }, [status.kind]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      businessSlug,
      name: String(fd.get('name') ?? ''),
      email: String(fd.get('email') ?? ''),
      phone: String(fd.get('phone') ?? '') || undefined,
      message: String(fd.get('message') ?? ''),
      acceptPrivacy: fd.get('acceptPrivacy') === 'on',
      [HONEYPOT_FIELD]: String(fd.get(HONEYPOT_FIELD) ?? ''),
      startedAt: startedAt.current || Date.now(),
    };

    // Si el campo trampa viene relleno, no avisamos: el servidor lo descarta en silencio.
    const parsed = contactFormSchema.safeParse({ ...payload, [HONEYPOT_FIELD]: '' });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Errors;
        next[key] ??= issue.message;
      }
      setErrors(next);
      const first = Object.keys(next)[0];
      if (first) (e.currentTarget.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }

    setErrors({});
    setStatus({ kind: 'sending' });
    try {
      const res = await fetch(contactEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: env.supabaseAnonKey,
          Authorization: `Bearer ${env.supabaseAnonKey}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) return setStatus({ kind: 'sent' });
      const body = (await res.json().catch(() => ({}))) as { error?: string; fieldErrors?: Errors };
      if (res.status === 422 && body.fieldErrors) setErrors(body.fieldErrors);
      setStatus({
        kind: 'error',
        message: body.error ?? 'No hemos podido enviar tu mensaje. Inténtalo de nuevo.',
      });
    } catch {
      setStatus({
        kind: 'error',
        message: 'No hay conexión. Comprueba tu internet y vuelve a intentarlo.',
      });
    }
  }

  if (status.kind === 'sent') {
    return (
      <div
        ref={successRef}
        tabIndex={-1}
        role="status"
        className="rounded-card border-2 border-koma-ink bg-white p-8 shadow-deck-sm"
      >
        <h3 className="text-2xl font-bold">¡Mensaje enviado!</h3>
        <p className="mt-2 text-koma-ink-muted">
          {businessName} lo recibirá al momento y te responderá a tu email. Gracias por escribir.
        </p>
      </div>
    );
  }

  const field =
    'mt-1 block w-full rounded-xl border-2 bg-white px-4 py-3 text-base text-koma-ink placeholder:text-koma-ink-muted focus:border-koma-pink-text focus:outline-none';
  const border = (k: keyof Errors) => (errors[k] ? 'border-koma-danger' : 'border-koma-line');
  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`${id}-${k}-error`} className="mt-1 text-sm text-koma-danger">
        {errors[k]}
      </p>
    ) : null;
  const a11y = (k: keyof Errors) => ({
    'aria-invalid': errors[k] ? true : undefined,
    'aria-describedby': errors[k] ? `${id}-${k}-error` : undefined,
  });

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="grid gap-5"
      aria-label={`Contactar con ${businessName}`}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-name`} className="text-sm font-medium">
            Nombre
          </label>
          <input
            id={`${id}-name`}
            name="name"
            autoComplete="name"
            required
            maxLength={120}
            className={`${field} ${border('name')}`}
            {...a11y('name')}
          />
          {err('name')}
        </div>
        <div>
          <label htmlFor={`${id}-email`} className="text-sm font-medium">
            Email
          </label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            className={`${field} ${border('email')}`}
            {...a11y('email')}
          />
          {err('email')}
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-phone`} className="text-sm font-medium">
          Teléfono <span className="font-normal text-koma-ink-muted">(opcional)</span>
        </label>
        <input
          id={`${id}-phone`}
          name="phone"
          type="tel"
          autoComplete="tel"
          maxLength={30}
          className={`${field} ${border('phone')}`}
          {...a11y('phone')}
        />
        {err('phone')}
      </div>
      <div>
        <label htmlFor={`${id}-message`} className="text-sm font-medium">
          Mensaje
        </label>
        <textarea
          id={`${id}-message`}
          name="message"
          rows={5}
          required
          maxLength={5000}
          placeholder="Cuéntale qué necesitas, dónde y para cuándo."
          className={`${field} ${border('message')} resize-y`}
          {...a11y('message')}
        />
        {err('message')}
      </div>

      {/* Campo trampa: invisible para personas y lectores de pantalla. */}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label htmlFor={`${id}-hp`}>No rellenes este campo</label>
        <input id={`${id}-hp`} name={HONEYPOT_FIELD} type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div>
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="acceptPrivacy"
            className="mt-0.5 h-5 w-5 shrink-0 accent-koma-ink"
            {...a11y('acceptPrivacy')}
          />
          <span>
            He leído y acepto la{' '}
            <Link
              href="/privacidad"
              className="font-medium text-koma-pink-text underline"
              target="_blank"
            >
              política de privacidad
            </Link>
            . Mis datos solo se usarán para responder a esta consulta.
          </span>
        </label>
        {err('acceptPrivacy')}
      </div>

      {status.kind === 'error' ? (
        <p role="alert" className="rounded-xl bg-[#FDECEF] px-4 py-3 text-sm text-koma-danger">
          {status.message}
        </p>
      ) : null}

      <div>
        <button
          type="submit"
          className={buttonClass.dark}
          disabled={status.kind === 'sending'}
          aria-busy={status.kind === 'sending'}
        >
          {status.kind === 'sending' ? 'Enviando…' : 'Enviar mensaje'}
        </button>
      </div>
    </form>
  );
}
