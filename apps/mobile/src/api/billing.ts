import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  BillingProfileRow,
  DepositRow,
  InvoiceRow,
  PaymentMethod,
} from '@komadeck/shared/types';
import type { BillingProfileInput, DepositDraftInput } from '@komadeck/shared/schemas';
import { invokeFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';

export const billingKeys = {
  all: (businessId: string) => ['billing', businessId] as const,
  profile: (businessId: string) => ['billing', businessId, 'profile'] as const,
  list: (businessId: string, clientId?: string) =>
    ['billing', businessId, 'list', clientId ?? 'all'] as const,
  invoice: (businessId: string, id: string) => ['billing', businessId, 'invoice', id] as const,
};

export type ClientRef = { name: string };
export type DepositWithClient = DepositRow & { client: ClientRef };
export type InvoiceWithClient = InvoiceRow & { client: ClientRef };

/** Recarga señales y facturas en cuanto cambian (p. ej. el cliente paga con Stripe). */
function useBillingRealtime(businessId: string) {
  const qc = useQueryClient();
  useEffect(() => {
    const refresh = () => void qc.invalidateQueries({ queryKey: billingKeys.all(businessId) });
    const filter = `business_id=eq.${businessId}`;
    const channel = supabase
      .channel(`billing:${businessId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deposits', filter }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'invoices', filter }, refresh)
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [businessId, qc]);
}

export function useBillingProfile(businessId: string) {
  return useQuery({
    queryKey: billingKeys.profile(businessId),
    queryFn: async (): Promise<BillingProfileRow | null> => {
      const { data, error } = await supabase
        .from('billing_profiles')
        .select('*')
        .eq('business_id', businessId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveBillingProfile(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: BillingProfileInput) => {
      const row = {
        business_id: businessId,
        ...v,
        province: v.province ?? null,
        iban: v.iban ?? null,
        payment_terms: v.payment_terms ?? null,
      };
      const { error } = await supabase.from('billing_profiles').upsert(row);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: billingKeys.profile(businessId) }),
  });
}

/** Abre el alta en Stripe (devuelve la URL) o comprueba si ya puede cobrar. */
export function useStripeConnect(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (action: 'onboard' | 'refresh') =>
      invokeFunction<{ url?: string; connected?: boolean; charges_enabled?: boolean }>(
        'billing-connect',
        { action },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: billingKeys.profile(businessId) }),
  });
}

export function useBilling(businessId: string, clientId?: string) {
  useBillingRealtime(businessId);
  return useQuery({
    queryKey: billingKeys.list(businessId, clientId),
    queryFn: async (): Promise<{
      deposits: DepositWithClient[];
      invoices: InvoiceWithClient[];
    }> => {
      let dq = supabase
        .from('deposits')
        .select('*, client:clients(name)')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
        .limit(100);
      let iq = supabase
        .from('invoices')
        .select('*, client:clients(name)')
        .eq('business_id', businessId)
        .order('issue_date', { ascending: false })
        .order('seq', { ascending: false })
        .limit(100);
      if (clientId) {
        dq = dq.eq('client_id', clientId);
        iq = iq.eq('client_id', clientId);
      }
      const [d, i] = await Promise.all([dq, iq]);
      if (d.error) throw d.error;
      if (i.error) throw i.error;
      return {
        deposits: d.data as unknown as DepositWithClient[],
        invoices: i.data as unknown as InvoiceWithClient[],
      };
    },
  });
}

export function useInvoice(businessId: string, id: string) {
  useBillingRealtime(businessId);
  return useQuery({
    queryKey: billingKeys.invoice(businessId, id),
    queryFn: async (): Promise<InvoiceWithClient> => {
      const { data, error } = await supabase
        .from('invoices')
        .select('*, client:clients(name)')
        .eq('id', id)
        .single();
      if (error) throw error;
      return data as unknown as InvoiceWithClient;
    },
  });
}

export type DepositResult = {
  ok: boolean;
  deposit_id: string;
  payment: 'link' | 'not_connected' | 'unavailable' | 'failed';
  url?: string;
  delivery?: 'sent' | 'simulated' | 'failed' | 'no_email' | 'skipped';
  error?: string;
  email_error?: string;
};

function useInvalidateBilling(businessId: string) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: billingKeys.all(businessId) });
}

export function useCreateDeposit(businessId: string) {
  const invalidate = useInvalidateBilling(businessId);
  return useMutation({
    mutationFn: (v: DepositDraftInput) =>
      invokeFunction<DepositResult>('deposit-create', v as Record<string, unknown>),
    onSuccess: invalidate,
  });
}

export function useRenewDepositLink(businessId: string) {
  const invalidate = useInvalidateBilling(businessId);
  return useMutation({
    mutationFn: (v: { deposit_id: string; send_email: boolean }) =>
      invokeFunction<DepositResult>('deposit-create', v),
    onSuccess: invalidate,
  });
}

export function useMarkDepositPaid(businessId: string) {
  const invalidate = useInvalidateBilling(businessId);
  return useMutation({
    mutationFn: async (v: { id: string; method: Exclude<PaymentMethod, 'card'> }) => {
      const { error } = await supabase.rpc('mark_deposit_paid', {
        p_deposit_id: v.id,
        p_method: v.method,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useCancelDeposit(businessId: string) {
  const invalidate = useInvalidateBilling(businessId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('cancel_deposit', { p_deposit_id: id });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export type IssueInvoiceInput = {
  client_id: string;
  lines: { concept: string; quantity: number; unit_cents: number }[];
  vat_rate: number;
  irpf_rate: number;
  vat_exempt_reason?: string;
  due_date?: string;
  notes?: string;
  deposit_ids: string[];
};

export function useIssueInvoice(businessId: string) {
  const invalidate = useInvalidateBilling(businessId);
  return useMutation({
    mutationFn: async (v: IssueInvoiceInput): Promise<InvoiceRow> => {
      const { data, error } = await supabase.rpc('issue_invoice', {
        p_client_id: v.client_id,
        p_lines: v.lines,
        p_vat_rate: v.vat_rate,
        p_irpf_rate: v.irpf_rate,
        p_vat_exempt_reason: v.vat_exempt_reason ?? null,
        p_due_date: v.due_date ?? null,
        p_notes: v.notes ?? null,
        p_deposit_ids: v.deposit_ids,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}

export type InvoiceSendResult = {
  ok: boolean;
  url?: string;
  delivery?: 'sent' | 'simulated' | 'failed';
  to?: string;
  error?: string;
};

export function useInvoicePdf() {
  return useMutation({
    mutationFn: (invoiceId: string) =>
      invokeFunction<InvoiceSendResult>('invoice-send', { invoice_id: invoiceId, action: 'pdf' }),
  });
}

export function useSendInvoice(businessId: string) {
  const invalidate = useInvalidateBilling(businessId);
  return useMutation({
    mutationFn: (v: { invoiceId: string; to?: string }) =>
      invokeFunction<InvoiceSendResult>('invoice-send', {
        invoice_id: v.invoiceId,
        action: 'send',
        ...(v.to ? { to: v.to } : {}),
      }),
    onSuccess: invalidate,
  });
}

export function useMarkInvoicePaid(businessId: string) {
  const invalidate = useInvalidateBilling(businessId);
  return useMutation({
    mutationFn: async (v: { id: string; method: PaymentMethod }) => {
      const { error } = await supabase.rpc('mark_invoice_paid', {
        p_invoice_id: v.id,
        p_method: v.method,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
