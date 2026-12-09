// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
/** Mismo criterio que public.admin_pin_problem() en la base de datos. */
export function adminPinProblem(pin: string): string | null {
  if (!/^\d{6}$/.test(pin)) return 'El PIN tiene que tener 6 números';
  if (
    /^(\d)\1{5}$/.test(pin) ||
    '01234567890'.includes(pin) ||
    '09876543210'.includes(pin) ||
    /^(\d\d)\1\1$/.test(pin) ||
    /^(\d\d\d)\1$/.test(pin)
  )
    return 'Ese PIN es muy fácil de adivinar. Evita repeticiones y secuencias';
  return null;
}
