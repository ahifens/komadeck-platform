import * as Crypto from 'expo-crypto';
import { isPwnedInRange } from '@komadeck/shared/schemas';

/**
 * ¿Aparece la contraseña en filtraciones conocidas? (servicio público «Have I Been Pwned»).
 * Solo se envían los 5 primeros caracteres del hash SHA-1 (k-anonimato): ni la contraseña
 * ni el email salen del móvil. Si no hay conexión devuelve null y no bloquea el alta
 * (Supabase aplica igualmente el mínimo de longitud).
 */
export async function isPasswordPwned(password: string): Promise<boolean | null> {
  try {
    const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA1, password);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(
      `https://api.pwnedpasswords.com/range/${hash.slice(0, 5).toUpperCase()}`,
      {
        headers: { 'Add-Padding': 'true' },
        signal: ctrl.signal,
      },
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    return isPwnedInRange(hash, await res.text());
  } catch {
    return null;
  }
}

export const PWNED_MESSAGE =
  'Esta contraseña ha aparecido en filtraciones de otras webs. Elige una única que no uses en ningún otro sitio.';
export const PASSWORD_HINT =
  'Mínimo 12 caracteres, con letras y números. Úsala solo aquí: mejor una frase larga que no tenga tu nombre ni tu email.';
