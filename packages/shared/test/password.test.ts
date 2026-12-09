import { describe, expect, it } from 'vitest';
import { isPwnedInRange, passwordProblems, passwordSchema, signUpSchema } from '../src/schemas';

describe('contraseñas largas y únicas', () => {
  it('acepta una frase larga con números', () => {
    expect(passwordProblems('Tazas de gres azul 1240')).toEqual([]);
    expect(passwordSchema.safeParse('Tazas de gres azul 1240').success).toBe(true);
  });

  it('exige 12 caracteres, letras y números', () => {
    expect(passwordProblems('Corta12')).toContain('Mínimo 12 caracteres');
    expect(passwordProblems('solamenteletras')).toContain('Incluye al menos un número');
    expect(passwordProblems('123498761234')).toContain('Incluye al menos una letra');
  });

  it('rechaza contraseñas típicas, secuencias y repeticiones', () => {
    for (const p of ['MiContraseña2026', 'qwertyuiop12', 'abcdefgh9876', 'mmmmmmmm1x2y'])
      expect(passwordProblems(p).join(' '), p).toMatch(/fácil de adivinar/);
  });

  it('rechaza contraseñas con tu nombre o email (sin importar tildes)', () => {
    const ctx = { email: 'lucia.martin@example.com', name: 'Lucía Martín' };
    expect(passwordProblems('ilustraLUCIA2026', ctx)).toContain(
      'No puede contener tu nombre ni tu email',
    );
    expect(passwordProblems('taller martin 77', ctx)).toContain(
      'No puede contener tu nombre ni tu email',
    );
    const r = signUpSchema.safeParse({
      fullName: 'Lucía Martín',
      email: 'lucia.martin@example.com',
      password: 'ilustraLUCIA2026',
      confirmPassword: 'ilustraLUCIA2026',
      acceptTerms: true,
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path[0] === 'password')).toBe(true);
  });

  it('detecta una contraseña filtrada en la respuesta por rango (k-anonimato)', () => {
    // SHA-1 de "password": 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
    const hash = '5baa61e4c9b93f3f0682250b6cf8331b7ee68fd8';
    const body =
      '0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9659365';
    expect(isPwnedInRange(hash, body)).toBe(true);
    expect(isPwnedInRange(hash, '0018A45C4D1DEF81644B54AB7F969B88D65:1')).toBe(false);
    // Las líneas de relleno (Add-Padding) vienen con recuento 0.
    expect(isPwnedInRange(hash, '1E4C9B93F3F0682250B6CF8331B7EE68FD8:0')).toBe(false);
  });
});
