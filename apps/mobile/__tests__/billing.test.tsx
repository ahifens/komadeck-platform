import { Alert } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { DepositRow } from '@komadeck/shared/types';
import {
  billingSummary,
  deductibleDeposits,
  depositResultMessage,
  depositView,
  draftTotals,
  invoiceLabel,
  parseLines,
} from '@/features/billing/logic';
import { ThemeProvider } from '@/theme';

const CLIENT = '20000000-0000-4000-8000-000000000001';
const dep = (o: Partial<DepositRow> = {}): DepositRow => ({
  id: 'd1',
  business_id: 'b1',
  client_id: CLIENT,
  concept: 'Retrato',
  total_cents: 24000,
  percent: 30,
  amount_cents: 7200,
  status: 'pending',
  payment_method: null,
  stripe_session_id: null,
  checkout_url: null,
  checkout_expires_at: null,
  stripe_payment_intent: null,
  paid_at: null,
  invoice_id: null,
  created_by: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  ...o,
});

describe('cobros: lógica', () => {
  it('lee los conceptos escritos a mano y marca los errores por fila', () => {
    expect(
      parseLines([
        { concept: 'Retrato', quantity: '1', price: '240' },
        { concept: '', quantity: '1', price: '' },
      ]),
    ).toEqual({ lines: [{ concept: 'Retrato', quantity: 1, unit_cents: 24000 }], errors: {} });
    expect(parseLines([{ concept: '', quantity: '0', price: 'x' }]).errors).toEqual({
      'lines.0.concept': 'Describe el concepto',
      'lines.0.quantity': 'Cantidad no válida',
      'lines.0.price': 'Escribe el precio (p. ej. 120 o 120,50)',
    });
  });

  it('totales en vivo con IVA, IRPF y señal', () => {
    const t = draftTotals([{ concept: 'a', quantity: '2', price: '100,50' }], 21, 15, 5000);
    expect(t).toMatchObject({
      subtotal_cents: 20100,
      vat_cents: 4221,
      irpf_cents: 3015,
      total_cents: 21306,
      due_cents: 16306,
    });
  });

  it('estado de la señal y del enlace de pago', () => {
    const now = Date.parse('2026-12-09T10:00:00Z');
    expect(
      depositView(
        dep({ checkout_url: 'https://x', checkout_expires_at: '2026-12-10T00:00:00Z' }),
        now,
      ),
    ).toMatchObject({ label: 'Pendiente de pago', canPay: true, linkExpired: false });
    expect(
      depositView(
        dep({ checkout_url: 'https://x', checkout_expires_at: '2026-12-09T09:00:00Z' }),
        now,
      ).linkExpired,
    ).toBe(true);
    expect(depositView(dep({ status: 'paid', payment_method: 'bizum' })).label).toBe(
      'Pagada · Bizum',
    );
  });

  it('solo se descuentan señales pagadas y sin factura del mismo cliente', () => {
    const list = [
      dep({ id: 'a', status: 'paid' }),
      dep({ id: 'b', status: 'paid', invoice_id: 'i1' }),
      dep({ id: 'c' }),
      dep({ id: 'd', status: 'paid', client_id: 'otro' }),
    ];
    expect(deductibleDeposits(list, CLIENT).map((d) => d.id)).toEqual(['a']);
  });

  it('resúmenes y etiquetas', () => {
    expect(
      invoiceLabel(
        { status: 'sent', due_cents: 1000, due_date: '2026-12-01' },
        new Date('2026-12-09'),
      ),
    ).toBe('Enviada · vencida · faltan 10,00 €');
    expect(billingSummary([dep(), dep({ status: 'paid' })], [])).toMatchObject({
      pendingDepositsCents: 7200,
      pendingDepositsCount: 1,
    });
    expect(depositResultMessage({ payment: 'link', delivery: 'no_email' }).body).toMatch(
      /WhatsApp/,
    );
    expect(depositResultMessage({ payment: 'not_connected', error: 'Conecta Stripe' })).toEqual({
      title: 'Señal guardada',
      body: 'Conecta Stripe',
    });
  });
});

// ─── Pantalla «Nueva factura» ────────────────────────────────────────────────
jest.mock('@/providers/AuthProvider', () => ({
  useAuth: () => ({ business: { id: 'b1', name: 'Estudio Lumen' }, isManager: true }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: { replace: (h: string) => mockReplace(h), push: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ clientId: '20000000-0000-4000-8000-000000000001' }),
}));
const mockIssue = jest.fn();
let mockProfile: unknown = {
  default_vat: 21,
  default_irpf: 15,
  deposit_percent: 30,
  stripe_charges_enabled: false,
};
const mockPaid = {
  id: '30000000-0000-4000-8000-000000000001',
  client_id: '20000000-0000-4000-8000-000000000001',
  status: 'paid',
  invoice_id: null,
  amount_cents: 7200,
  concept: 'Retrato',
};
jest.mock('@/api/billing', () => ({
  useBillingProfile: () => ({ isPending: false, isError: false, data: mockProfile }),
  useBilling: () => ({
    isPending: false,
    isError: false,
    data: { deposits: [mockPaid], invoices: [] },
  }),
  useIssueInvoice: () => ({ mutateAsync: mockIssue, isPending: false }),
}));
jest.mock('@/api/clients', () => ({
  useClient: () => ({
    isPending: false,
    isError: false,
    data: {
      client: { id: 'c', name: 'Marta Demo', tax_id: '00000000T', billing_address: 'Valencia' },
      conversations: [],
      works: [],
    },
  }),
}));

import NewInvoiceScreen from '../app/(tabs)/clients/invoice-new';

const wrap = () =>
  render(
    <ThemeProvider forced="light">
      <NewInvoiceScreen />
    </ThemeProvider>,
  );

describe('Nueva factura', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfile = { default_vat: 21, default_irpf: 15, deposit_percent: 30 };
  });

  it('calcula el total, descuenta la señal y emite tras confirmar', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    mockIssue.mockResolvedValue({ id: 'inv1' });
    await wrap();
    await fireEvent.changeText(screen.getByLabelText('Concepto 1'), 'Retrato a acuarela');
    await fireEvent.changeText(screen.getByLabelText('Precio unidad sin IVA (€)'), '240');
    // 240 + 21 % − 15 % = 254,40
    expect(screen.getByText('Total: 254,40 €')).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(screen.getByText('Falta por pagar: 182,40 €')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Emitir factura' }));
    expect(alert).toHaveBeenCalledWith(
      'Emitir factura',
      expect.stringContaining('no se puede cambiar ni borrar'),
      expect.any(Array),
    );
    const buttons = alert.mock.calls[0]![2] as { text: string; onPress?: () => Promise<void> }[];
    await buttons.find((b) => b.text === 'Emitir')!.onPress!();
    expect(mockIssue).toHaveBeenCalledWith(
      expect.objectContaining({
        lines: [{ concept: 'Retrato a acuarela', quantity: 1, unit_cents: 24000 }],
        vat_rate: 21,
        irpf_rate: 15,
        deposit_ids: ['30000000-0000-4000-8000-000000000001'],
      }),
    );
    expect(mockReplace).toHaveBeenCalledWith('/clients/invoices/inv1');
  });

  it('no deja emitir sin conceptos válidos', async () => {
    await wrap();
    await fireEvent.press(screen.getByRole('button', { name: 'Emitir factura' }));
    expect(screen.getByText('Describe el concepto')).toBeTruthy();
    expect(mockIssue).not.toHaveBeenCalled();
  });

  it('IVA 0 % pide el motivo de la exención', async () => {
    jest.spyOn(Alert, 'alert');
    await wrap();
    await fireEvent.changeText(screen.getByLabelText('Concepto 1'), 'Taller');
    await fireEvent.changeText(screen.getByLabelText('Precio unidad sin IVA (€)'), '50');
    await fireEvent.press(screen.getByRole('button', { name: '0 %' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Emitir factura' }));
    expect(screen.getByText(/indica el motivo de la exención/)).toBeTruthy();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('sin datos de facturación explica qué falta', async () => {
    mockProfile = null;
    await wrap();
    expect(screen.getByText('Faltan tus datos de facturación')).toBeTruthy();
  });
});
