// Edge Function: factura en PDF y envío por correo. Secretos: RESEND_API_KEY (opcional), EMAIL_FROM.
import { createAdminClient, createUserClient, userFromToken } from '../_shared/supabase-admin.ts';
import { sendWithResend } from '../_shared/resend.ts';
import { handleInvoiceSend, type InvoiceContext } from './handler.ts';

const admin = createAdminClient();
const resendKey = Deno.env.get('RESEND_API_KEY');

Deno.serve((req) =>
  handleInvoiceSend(req, {
    getUser: userFromToken(admin),
    loadInvoice: async (token, id) => {
      const { data } = await createUserClient(token)
        .from('invoices')
        .select('*, business:businesses!inner(name, contact_email)')
        .eq('id', id)
        .maybeSingle();
      return (data as unknown as InvoiceContext | null) ?? null;
    },
    storePdf: async (path, pdf) => {
      const up = await admin.storage
        .from('invoices')
        .upload(path, pdf, { contentType: 'application/pdf', upsert: true });
      if (up.error) throw up.error;
      const { data, error } = await admin.storage.from('invoices').createSignedUrl(path, 600);
      if (error || !data) throw error ?? new Error('Sin enlace');
      return data.signedUrl;
    },
    markSent: async (token, id, to) => {
      const { error } = await createUserClient(token).rpc('mark_invoice_sent', {
        p_invoice_id: id,
        p_to: to,
      });
      if (error) throw error;
    },
    sendEmail: resendKey ? (email) => sendWithResend(resendKey, email) : undefined,
    config: {
      from: Deno.env.get('EMAIL_FROM') ?? '{business} vía KomaDeck <onboarding@resend.dev>',
    },
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
