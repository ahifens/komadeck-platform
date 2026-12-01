import type { BusinessRole, TeamUsage } from '@komadeck/shared/types';
import { formatMoney } from '@komadeck/shared/types';

const periodLabel = (p: TeamUsage['period']) => (p === 'year' ? 'año' : 'mes');

/** Resumen del plan: "3 de 5 miembros incluidos" o "7 miembros · 2 extra · 4,00 €/mes". */
export function usageSummary(u: TeamUsage): { title: string; detail: string } {
  if (u.extra_members === 0) {
    const left = u.included_members - u.members;
    return {
      title: `${u.members} de ${u.included_members} miembros incluidos`,
      detail:
        left > 0
          ? `Te quedan ${left} sin coste. Después, ${formatMoney(u.extra_member_cents, u.currency)}/${periodLabel(u.period)} por miembro.`
          : `Cada miembro más costará ${formatMoney(u.extra_member_cents, u.currency)}/${periodLabel(u.period)}.`,
    };
  }
  return {
    title: `${u.members} miembros · ${u.extra_members} extra`,
    detail: `Coste extra: ${formatMoney(u.extra_total_cents, u.currency)}/${periodLabel(u.period)} (${formatMoney(u.extra_member_cents, u.currency)} por cada miembro por encima de ${u.included_members}).`,
  };
}

/**
 * Aviso antes de invitar: cuenta miembros + invitaciones pendientes (cuando acepten
 * pasarán a contar). null si la nueva persona entra dentro de lo incluido.
 */
export function inviteCostWarning(u: TeamUsage): string | null {
  const afterInvite = u.members + u.pending_invitations + 1;
  if (afterInvite <= u.included_members) return null;
  const extra = afterInvite - u.included_members;
  return `Tu plan incluye ${u.included_members} miembros. Si acepta, tendrás ${extra} extra: +${formatMoney(u.extra_member_cents, u.currency)}/${periodLabel(u.period)} por esta persona (${formatMoney(extra * u.extra_member_cents, u.currency)}/${periodLabel(u.period)} en total).`;
}

/** Qué puede hacer `me` sobre `target` en la pantalla de equipo. */
export function memberActions(me: BusinessRole, target: BusinessRole, isSelf: boolean) {
  return {
    canRemove:
      !isSelf && target !== 'owner' && (me === 'owner' || (me === 'admin' && target === 'member')),
    canChangeRole: !isSelf && me === 'owner' && target !== 'owner',
    canLeave: isSelf && me !== 'owner',
  };
}

/** Roles que puede asignar al invitar. */
export function invitableRoles(me: BusinessRole | null): ('admin' | 'member')[] {
  if (me === 'owner') return ['member', 'admin'];
  if (me === 'admin') return ['member'];
  return [];
}
