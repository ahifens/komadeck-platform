import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { TeamUsage } from '@komadeck/shared/types';
import {
  inviteCostWarning,
  invitableRoles,
  memberActions,
  usageSummary,
} from '@/features/team/logic';
import { ThemeProvider } from '@/theme';

const usage = (o: Partial<TeamUsage> = {}): TeamUsage => ({
  members: 3,
  pending_invitations: 0,
  included_members: 5,
  extra_members: 0,
  extra_member_cents: 200,
  extra_total_cents: 0,
  base_plan_cents: 1500,
  total_cents: 1500,
  currency: 'EUR',
  period: 'month',
  ...o,
});
// Intl en Node usa espacio duro antes de "€".
const eur = (s: string) => s.replace(/\u00a0/g, ' ');

describe('tarifa del equipo', () => {
  it('resume el uso dentro de lo incluido', () => {
    const s = usageSummary(usage());
    expect(s.title).toBe('3 de 5 miembros incluidos');
    expect(eur(s.detail)).toBe(
      'Plan base 15,00 €/mes. Te quedan 2 sin coste extra; después, 2,00 €/mes por miembro.',
    );
    expect(eur(s.total)).toBe('Total: 15,00 €/mes');
  });

  it('muestra el coste extra a partir del sexto', () => {
    const s = usageSummary(
      usage({ members: 7, extra_members: 2, extra_total_cents: 400, total_cents: 1900 }),
    );
    expect(s.title).toBe('7 miembros · 2 extra');
    expect(eur(s.detail)).toBe(
      'Plan base 15,00 €/mes + 4,00 €/mes por 2 miembros por encima de 5 (2,00 € cada uno).',
    );
    expect(eur(s.total)).toBe('Total: 19,00 €/mes');
  });

  it('avisa antes de invitar si la persona supera lo incluido (contando pendientes)', () => {
    expect(inviteCostWarning(usage({ members: 3, pending_invitations: 1 }))).toBeNull();
    expect(eur(inviteCostWarning(usage({ members: 4, pending_invitations: 1 }))!)).toMatch(
      /tendrás 1 extra: \+2,00 €\/mes/,
    );
    expect(
      eur(inviteCostWarning(usage({ members: 6, extra_members: 1, extra_total_cents: 200 }))!),
    ).toMatch(/2 extra.*4,00 €\/mes en total/);
  });
});

describe('permisos en la pantalla de equipo', () => {
  it('dueño, administrador y empleado', () => {
    expect(memberActions('owner', 'member', false)).toEqual({
      canRemove: true,
      canChangeRole: true,
      canLeave: false,
    });
    expect(memberActions('admin', 'member', false)).toMatchObject({
      canRemove: true,
      canChangeRole: false,
    });
    expect(memberActions('admin', 'admin', false).canRemove).toBe(false);
    expect(memberActions('member', 'member', false)).toEqual({
      canRemove: false,
      canChangeRole: false,
      canLeave: false,
    });
    expect(memberActions('member', 'member', true).canLeave).toBe(true);
    expect(memberActions('owner', 'owner', true).canLeave).toBe(false);
    expect(invitableRoles('owner')).toEqual(['member', 'admin']);
    expect(invitableRoles('admin')).toEqual(['member']);
    expect(invitableRoles('member')).toEqual([]);
  });
});

// ─── Pantalla de Equipo ───────────────────────────────────────────────────
const mockAuth = jest.fn();
jest.mock('@/providers/AuthProvider', () => ({ useAuth: () => mockAuth() }));
// Panel de administración ya desbloqueado (el PIN se prueba en admin.test.tsx).
jest.mock('@/api/admin', () => {
  const m = () => ({ mutate: jest.fn(), mutateAsync: jest.fn(), isPending: false });
  return {
    useAdminStatus: () => ({
      isPending: false,
      isError: false,
      data: {
        hasPin: true,
        unlockedUntil: '2999-01-01T00:00:00Z',
        lockedUntil: null,
        canReset: false,
      },
    }),
    useUnlockAdmin: m,
    useSetAdminPin: m,
    useLockAdmin: m,
  };
});
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));
const mockTeam = jest.fn();
const mockInvite = jest.fn();
const noop = () => ({ mutate: jest.fn(), isPending: false });
const mockRemove = jest.fn();
jest.mock('@/api/team', () => ({
  useTeam: () => mockTeam(),
  useInvite: () => ({ mutateAsync: mockInvite, isPending: false }),
  useRevokeInvitation: noop,
  useRemoveMember: () => ({ mutate: mockRemove, isPending: false }),
  useSetRole: noop,
  useLeaveBusiness: noop,
}));

import TeamScreen from '../app/(tabs)/settings/team';

const members = [
  {
    business_id: 'b1',
    user_id: 'u1',
    role: 'owner',
    email: 'lumen@x.com',
    full_name: 'Lucía',
    created_at: '',
  },
  {
    business_id: 'b1',
    user_id: 'u2',
    role: 'member',
    email: 'nora@x.com',
    full_name: 'Nora',
    created_at: '',
  },
];
const wrap = () =>
  render(
    <ThemeProvider forced="light">
      <TeamScreen />
    </ThemeProvider>,
  );

describe('TeamScreen', () => {
  beforeEach(() => {
    mockInvite.mockReset();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  it('el dueño ve el uso del plan e invita (sin coste extra)', async () => {
    mockAuth.mockReturnValue({
      business: { id: 'b1', name: 'Lumen' },
      session: { user: { id: 'u1' } },
      role: 'owner',
      isManager: true,
    });
    mockTeam.mockReturnValue({
      isPending: false,
      isError: false,
      data: { members, invitations: [], usage: usage({ members: 2 }) },
    });
    mockInvite.mockResolvedValue({ delivery: 'sent' });
    await wrap();
    expect(screen.getByText('2 de 5 miembros incluidos')).toBeTruthy();
    expect(screen.getByText(/Total: 15,00/)).toBeTruthy();
    expect(screen.getByText('Lucía (tú)')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'Ivan@Example.com');
    await fireEvent.press(screen.getByText('Administrador'));
    await fireEvent.press(screen.getByText('Invitar'));
    expect(mockInvite).toHaveBeenCalledWith({ email: 'ivan@example.com', role: 'admin' });
    expect(await screen.findByText('Invitación enviada a ivan@example.com.')).toBeTruthy();
  });

  it('pide confirmación si el invitado tendrá coste extra', async () => {
    mockAuth.mockReturnValue({
      business: { id: 'b1', name: 'Lumen' },
      session: { user: { id: 'u1' } },
      role: 'owner',
      isManager: true,
    });
    mockTeam.mockReturnValue({
      isPending: false,
      isError: false,
      data: { members, invitations: [], usage: usage({ members: 5 }) },
    });
    await wrap();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'sexto@example.com');
    await fireEvent.press(screen.getByText('Invitar'));
    expect(Alert.alert).toHaveBeenCalledWith(
      'Miembro con coste extra',
      expect.stringMatching(/2,00/),
      expect.anything(),
    );
    expect(mockInvite).not.toHaveBeenCalled();
  });

  it('un empleado ve el equipo pero no puede invitar y puede salir', async () => {
    mockAuth.mockReturnValue({
      business: { id: 'b1', name: 'Lumen' },
      session: { user: { id: 'u2' } },
      role: 'member',
      isManager: false,
    });
    mockTeam.mockReturnValue({
      isPending: false,
      isError: false,
      data: { members, invitations: [], usage: usage({ members: 2 }) },
    });
    await wrap();
    expect(screen.queryByText('Invitar a alguien')).toBeNull();
    expect(screen.getByText(/solo el dueño o un administrador pueden invitar/)).toBeTruthy();
    expect(screen.getByText('Salir del equipo')).toBeTruthy();
  });

  it('el dueño expulsa a un miembro tras confirmar y ve cuántos plazos quedan libres', async () => {
    mockAuth.mockReturnValue({
      business: { id: 'b1', name: 'Lumen' },
      session: { user: { id: 'u1' } },
      role: 'owner',
      isManager: true,
    });
    mockTeam.mockReturnValue({
      isPending: false,
      isError: false,
      data: { members, invitations: [], usage: usage({ members: 2 }) },
    });
    mockRemove.mockImplementation((_id: string, o: { onSuccess: (n: number) => void }) =>
      o.onSuccess(2),
    );
    await wrap();
    // El dueño no tiene botón de expulsar sobre sí mismo.
    expect(screen.queryByLabelText('Expulsar a Lucía')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Expulsar a Nora'));
    expect(mockRemove).not.toHaveBeenCalled();
    const [title, body, buttons] = (Alert.alert as jest.Mock).mock.calls.at(-1)!;
    expect(title).toBe('¿Expulsar a Nora?');
    expect(body).toMatch(/Sin asignar/);
    await act(async () => buttons.find((b: { text: string }) => b.text === 'Expulsar').onPress());
    expect(mockRemove).toHaveBeenCalledWith('u2', expect.anything());
    expect(
      await screen.findByText(/Has expulsado a Nora del equipo. Tenía 2 plazos pendientes/),
    ).toBeTruthy();
  });

  it('un empleado no puede expulsar a nadie', async () => {
    mockAuth.mockReturnValue({
      business: { id: 'b1', name: 'Lumen' },
      session: { user: { id: 'u2' } },
      role: 'member',
      isManager: false,
    });
    mockTeam.mockReturnValue({
      isPending: false,
      isError: false,
      data: { members, invitations: [], usage: usage({ members: 2 }) },
    });
    await wrap();
    expect(screen.queryByText('Expulsar')).toBeNull();
  });
});
