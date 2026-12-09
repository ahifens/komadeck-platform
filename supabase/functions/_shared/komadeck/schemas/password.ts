// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
/**
 * Reglas de contraseña: largas y únicas.
 *  · Mínimo 12 caracteres (máximo 72, límite de bcrypt), con letras y números.
 *  · No pueden contener tu nombre, tu email ni el nombre de la app.
 *  · Nada de contraseñas típicas ni repeticiones («aaaa…», «1234…»).
 *  · Además, la app comprueba que no aparezca en filtraciones conocidas (ver isPwnedInRange).
 */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 72;

const COMMON = [
  'password',
  'contraseña',
  'contrasena',
  'qwerty',
  'asdfgh',
  'zxcvbn',
  'abc123',
  'iloveyou',
  'teamo',
  'admin',
  'welcome',
  'bienvenido',
  'letmein',
  'komadeck',
  'monkey',
  'dragon',
  'football',
  'futbol',
  'barcelona',
  'madrid',
];

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Fragmentos personales de 4+ letras: partes del email y del nombre. */
function personalParts(ctx: { email?: string; name?: string }): string[] {
  const parts = [
    ...(ctx.email
      ? norm(ctx.email)
          .split('@')[0]!
          .split(/[^a-z0-9]+/)
      : []),
    ...(ctx.email ? [norm(ctx.email).split('@')[0]!] : []),
    ...(ctx.name ? norm(ctx.name).split(/[^a-z0-9ñ]+/) : []),
  ];
  return [...new Set(parts.filter((p) => p.length >= 4))];
}

function hasRun(p: string): boolean {
  if (/(.)\1{3,}/.test(p)) return true;
  const seqs = ['0123456789', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  for (let i = 0; i + 5 <= p.length; i++) {
    const chunk = p.slice(i, i + 5);
    const rev = [...chunk].reverse().join('');
    if (seqs.some((s) => s.includes(chunk) || s.includes(rev))) return true;
  }
  return false;
}

/** Devuelve los problemas de la contraseña (vacío si es válida). */
export function passwordProblems(
  password: string,
  ctx: { email?: string; name?: string } = {},
): string[] {
  const out: string[] = [];
  if (password.length < PASSWORD_MIN) out.push(`Mínimo ${PASSWORD_MIN} caracteres`);
  if (password.length > PASSWORD_MAX) out.push(`Máximo ${PASSWORD_MAX} caracteres`);
  if (!/\p{L}/u.test(password)) out.push('Incluye al menos una letra');
  if (!/\d/.test(password)) out.push('Incluye al menos un número');
  const p = norm(password);
  if (COMMON.some((c) => p.includes(c)) || hasRun(p))
    out.push('Es demasiado fácil de adivinar: evita palabras típicas y secuencias');
  if (personalParts(ctx).some((part) => p.includes(part)))
    out.push('No puede contener tu nombre ni tu email');
  return out;
}

/**
 * Comprueba la respuesta de la API de contraseñas filtradas (k-anonimato): solo se envían los
 * 5 primeros caracteres del hash SHA-1 y aquí se busca el resto en la lista devuelta.
 */
export function isPwnedInRange(sha1Hex: string, rangeBody: string): boolean {
  const suffix = sha1Hex.slice(5).toUpperCase();
  return rangeBody.split(/\r?\n/).some((line) => {
    const [s, count] = line.trim().split(':');
    return s === suffix && Number(count) > 0;
  });
}
