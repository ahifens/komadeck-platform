'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { chatStartSchema, HONEYPOT_FIELD } from '@komadeck/shared/schemas';
import { browserSupabase, callFunction, visitorToken } from '@/lib/supabase-browser';
import { buttonClass } from './ui';

type Msg = { id: string; author: 'client' | 'business'; body: string; created_at: string };
type Stored = { conversationId: string; name: string };
type Errors = Partial<Record<'name' | 'email' | 'message' | 'acceptPrivacy', string>>;

const storageKey = (slug: string) => `komadeck:chat:${slug}`;

function readStored(slug: string): Stored | null {
  try {
    const raw = localStorage.getItem(storageKey(slug));
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

const timeFmt = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });

/** Chat en directo con el negocio. La conversación se guarda en este navegador para poder volver. */
export function ChatWidget({
  businessSlug,
  businessName,
}: {
  businessSlug: string;
  businessName: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [stored, setStored] = useState<Stored | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'sending' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [draft, setDraft] = useState('');
  const startedAt = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setStored(readStored(businessSlug));
    startedAt.current = Date.now();
  }, [businessSlug]);

  const addMessages = useCallback((incoming: Msg[]) => {
    setMessages((list) => {
      const map = new Map(list.map((m) => [m.id, m]));
      for (const m of incoming) map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
    });
  }, []);

  // Carga el historial y escucha respuestas en tiempo real.
  useEffect(() => {
    if (!open || !stored) return;
    const sb = browserSupabase();
    let cancelled = false;
    setStatus('loading');
    sb.from('messages')
      .select('id, author, body, created_at')
      .eq('conversation_id', stored.conversationId)
      .order('created_at')
      .then(({ data, error: e }) => {
        if (cancelled) return;
        if (e) {
          setStatus('error');
          setError('No hemos podido cargar la conversación.');
          return;
        }
        if (!data?.length) {
          // Sesión perdida (se borraron los datos del navegador): empezamos de nuevo.
          localStorage.removeItem(storageKey(businessSlug));
          setStored(null);
          setStatus('idle');
          return;
        }
        addMessages(data as Msg[]);
        setStatus('idle');
      });
    const channel = sb
      .channel(`chat:${stored.conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${stored.conversationId}`,
        },
        (payload) => addMessages([payload.new as Msg]),
      )
      .subscribe();
    return () => {
      cancelled = true;
      void sb.removeChannel(channel);
    };
  }, [open, stored, businessSlug, addMessages]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages.length]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>('input, textarea')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stored]);

  async function start(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const payload = {
      businessSlug,
      name: String(fd.get('name') ?? ''),
      email: String(fd.get('email') ?? ''),
      message: String(fd.get('message') ?? ''),
      acceptPrivacy: fd.get('acceptPrivacy') === 'on',
      [HONEYPOT_FIELD]: String(fd.get(HONEYPOT_FIELD) ?? ''),
      startedAt: startedAt.current || Date.now(),
    };
    const parsed = chatStartSchema.safeParse({ ...payload, [HONEYPOT_FIELD]: '' });
    if (!parsed.success) {
      const next: Errors = {};
      for (const i of parsed.error.issues) next[i.path[0] as keyof Errors] ??= i.message;
      return setErrors(next);
    }
    setErrors({});
    setStatus('sending');
    try {
      const sb = browserSupabase();
      const token = await visitorToken(sb);
      const r = await callFunction<{
        conversationId?: string | null;
        error?: string;
        fieldErrors?: Errors;
      }>('chat-start', token, payload);
      if (!r.ok || !r.data.conversationId) {
        if (r.data.fieldErrors) setErrors(r.data.fieldErrors);
        throw new Error(r.data.error ?? 'No hemos podido abrir el chat. Inténtalo de nuevo.');
      }
      const s = { conversationId: r.data.conversationId, name: parsed.data.name };
      localStorage.setItem(storageKey(businessSlug), JSON.stringify(s));
      setStored(s);
      setStatus('idle');
    } catch (err) {
      setStatus('error');
      setError((err as Error).message);
    }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !stored) return;
    setStatus('sending');
    setError(null);
    try {
      const token = await visitorToken(browserSupabase());
      const r = await callFunction<{ messageId?: string; error?: string }>('chat-send', token, {
        conversationId: stored.conversationId,
        body,
      });
      if (!r.ok || !r.data.messageId)
        throw new Error(r.data.error ?? 'No se pudo enviar. Inténtalo de nuevo.');
      addMessages([
        { id: r.data.messageId, author: 'client', body, created_at: new Date().toISOString() },
      ]);
      setDraft('');
      setStatus('idle');
    } catch (err) {
      setStatus('error');
      setError((err as Error).message);
    }
  }

  function reset() {
    localStorage.removeItem(storageKey(businessSlug));
    setStored(null);
    setMessages([]);
    startedAt.current = Date.now();
  }

  const field =
    'mt-1 block w-full rounded-xl border-2 border-koma-line bg-white px-3 py-2 text-koma-ink focus:border-koma-pink-text focus:outline-none';

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open ? (
        <div
          ref={panelRef}
          id={`${id}-panel`}
          role="dialog"
          aria-label={`Chat con ${businessName}`}
          className="flex max-h-[min(640px,calc(100dvh-6rem))] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-card border border-koma-line bg-white shadow-[0_20px_60px_-20px_rgba(20,14,46,0.35)]"
        >
          <div className="flex items-center justify-between gap-3 bg-koma-ink px-4 py-3 text-koma-off">
            <div>
              <p className="font-display font-bold">{businessName}</p>
              <p className="text-xs text-[#A5A5AC]">Te responderá en este chat</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                toggleRef.current?.focus();
              }}
              className="rounded-full px-3 py-1 text-sm hover:bg-white/10"
              aria-label="Cerrar chat"
            >
              ✕
            </button>
          </div>

          {!stored ? (
            <form
              noValidate
              onSubmit={start}
              className="grid gap-3 overflow-y-auto p-4 text-sm"
              aria-label="Empezar chat"
            >
              <p className="text-koma-ink-muted">
                Déjanos tu nombre y email para que {businessName} pueda responderte aunque cierres
                la página.
              </p>
              {(['name', 'email'] as const).map((k) => (
                <div key={k}>
                  <label htmlFor={`${id}-${k}`} className="font-medium">
                    {k === 'name' ? 'Nombre' : 'Email'}
                  </label>
                  <input
                    id={`${id}-${k}`}
                    name={k}
                    type={k === 'email' ? 'email' : 'text'}
                    autoComplete={k}
                    className={field}
                    aria-invalid={errors[k] ? true : undefined}
                    aria-describedby={errors[k] ? `${id}-${k}-err` : undefined}
                  />
                  {errors[k] ? (
                    <p id={`${id}-${k}-err`} className="mt-1 text-koma-danger">
                      {errors[k]}
                    </p>
                  ) : null}
                </div>
              ))}
              <div>
                <label htmlFor={`${id}-message`} className="font-medium">
                  Mensaje
                </label>
                <textarea
                  id={`${id}-message`}
                  name="message"
                  rows={3}
                  maxLength={2000}
                  className={`${field} resize-none`}
                  aria-invalid={errors.message ? true : undefined}
                />
                {errors.message ? <p className="mt-1 text-koma-danger">{errors.message}</p> : null}
              </div>
              <div
                aria-hidden="true"
                className="absolute -left-[10000px] h-px w-px overflow-hidden"
              >
                <input name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" />
              </div>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  name="acceptPrivacy"
                  className="mt-0.5 h-4 w-4 accent-koma-ink"
                  aria-invalid={errors.acceptPrivacy ? true : undefined}
                />
                <span>
                  Acepto la{' '}
                  <Link
                    href="/privacidad"
                    target="_blank"
                    className="text-koma-pink-text underline"
                  >
                    política de privacidad
                  </Link>
                </span>
              </label>
              {errors.acceptPrivacy ? (
                <p className="text-koma-danger">{errors.acceptPrivacy}</p>
              ) : null}
              {error ? (
                <p role="alert" className="text-koma-danger">
                  {error}
                </p>
              ) : null}
              <button type="submit" className={buttonClass.dark} disabled={status === 'sending'}>
                {status === 'sending' ? 'Abriendo chat…' : 'Empezar chat'}
              </button>
            </form>
          ) : (
            <>
              <div
                ref={listRef}
                className="flex-1 space-y-2 overflow-y-auto bg-koma-off p-4"
                aria-live="polite"
                aria-label="Mensajes"
              >
                {status === 'loading' && !messages.length ? (
                  <p className="text-center text-sm text-koma-ink-muted">Cargando conversación…</p>
                ) : null}
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.author === 'client' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.author === 'client' ? 'bg-koma-ink text-koma-off' : 'bg-white text-koma-ink'}`}
                    >
                      <span className="sr-only">
                        {m.author === 'client' ? 'Tú: ' : `${businessName}: `}
                      </span>
                      <p className="whitespace-pre-line">{m.body}</p>
                      <p
                        className={`mt-1 text-[11px] ${m.author === 'client' ? 'text-[#A5A5AC]' : 'text-koma-ink-muted'}`}
                      >
                        {timeFmt.format(new Date(m.created_at))}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              {error ? (
                <p role="alert" className="px-4 pt-2 text-sm text-koma-danger">
                  {error}
                </p>
              ) : null}
              <form
                onSubmit={send}
                className="flex items-end gap-2 border-t border-koma-line p-3"
                aria-label="Enviar mensaje"
              >
                <label htmlFor={`${id}-draft`} className="sr-only">
                  Tu mensaje
                </label>
                <textarea
                  id={`${id}-draft`}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  rows={1}
                  maxLength={2000}
                  placeholder="Escribe un mensaje…"
                  className="max-h-32 flex-1 resize-none rounded-xl border-2 border-koma-line px-3 py-2 text-sm focus:border-koma-pink-text focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-11 rounded-full bg-koma-ink px-4 font-display text-sm font-bold text-koma-off disabled:opacity-50"
                  disabled={!draft.trim() || status === 'sending'}
                >
                  Enviar
                </button>
              </form>
              <button
                type="button"
                onClick={reset}
                className="pb-2 text-xs text-koma-ink-muted underline"
              >
                Empezar otra conversación
              </button>
            </>
          )}
        </div>
      ) : null}

      <button
        ref={toggleRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        className="inline-flex min-h-12 items-center gap-2 rounded-full bg-koma-ink px-5 py-3 font-display font-bold text-koma-off shadow-lg"
      >
        <span aria-hidden="true">💬</span>{' '}
        {open ? 'Cerrar chat' : stored ? 'Volver al chat' : 'Chatear'}
      </button>
    </div>
  );
}
