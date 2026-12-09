import type { BusinessRole, TeamUsage } from '@komadeck/shared/types';
import { formatMoney } from '@komadeck/shared/types';

const periodLabel = (p: TeamUsage['period']) => (p === 'year' ? 'año' : 'mes');

/**
 * Resumen del plan: "Plan base 15,00 €/mes · 3 de 5 miembros incluidos" o, con extras,
 * "7 miembros · 2 extra" y el total mensual (base + extras).
 */
export function usageSummary(u: TeamUsage): { title: string; detail: string; total: string } {
  const per = periodLabel(u.period);
  const base = `Plan base ${formatMoney(u.base_plan_cents, u.currency)}/${per}`;
  const total = `Total: ${formatMoney(u.total_cents, u.currency)}/${per}`;
  if (u.extra_members === 0) {
    const left = u.included_members - u.members;
    return {
      title: `${u.members} de ${u.included_members} miembros incluidos`,
      detail:
        left > 0
          ? `${base}. Te quedan ${left} sin coste extra; después, ${formatMoney(u.extra_member_cents, u.currency)}/${per} por miembro.`
          : `${base}. Cada miembro más costará ${formatMoney(u.extra_member_cents, u.currency)}/${per}.`,
      total,
    };
  }
  return {
    title: `${u.members} miembros · ${u.extra_members} extra`,
    detail: `${base} + ${formatMoney(u.extra_total_cents, u.currency)}/${per} por ${u.extra_members} ${u.extra_members === 1 ? 'miembro' : 'miembros'} por encima de ${u.included_members} (${formatMoney(u.extra_member_cents, u.currency)} cada uno).`,
    total,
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

/** Texto de confirmación al expulsar a alguien del equipo. */
export function expelWarning(name: string, businessName: string): string {
  return `${name} perderá al momento el acceso a ${businessName}: clientes, mensajes, trabajos y calendario. Sus plazos pendientes quedarán «Sin asignar». Si cambias de idea, puedes volver a invitarle.`;
}

/** Mensaje tras expulsar: incluye los plazos que han quedado libres. */
export function expelDone(name: string, freed: number): string {
  const tail =
    freed === 0
      ? ''
      : freed === 1
        ? ' Tenía 1 plazo pendiente: ahora está «Sin asignar» en el calendario.'
        : ` Tenía ${freed} plazos pendientes: ahora están «Sin asignar» en el calendario.`;
  return `Has expulsado a ${name} del equipo.${tail}`;
}

/** Roles que puede asignar al invitar. */
export function invitableRoles(me: BusinessRole | null): ('admin' | 'member')[] {
  if (me === 'owner') return ['member', 'admin'];
  if (me === 'admin') return ['member'];
  return [];
}
