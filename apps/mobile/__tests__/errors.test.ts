import { friendlyError } from '@/lib/errors';

describe('friendlyError', () => {
  it('traduce errores comunes', () => {
    expect(friendlyError({ message: 'Invalid login credentials' })).toBe(
      'El email o la contraseña no son correctos.',
    );
    expect(
      friendlyError({
        code: '23505',
        message: 'duplicate key value violates unique constraint "businesses_slug_key"',
      }),
    ).toMatch(/dirección ya está en uso/);
    expect(friendlyError(new Error('Network request failed'))).toMatch(/No hay conexión/);
    expect(friendlyError(undefined)).toBe('Algo ha fallado. Vuelve a intentarlo.');
  });
});
