import { describe, expect, it } from 'vitest';
import { adminPinProblem } from '../src/schemas';

describe('PIN del panel de administración', () => {
  it('acepta 6 números no triviales', () => {
    expect(adminPinProblem('730194')).toBeNull();
    expect(adminPinProblem('482916')).toBeNull();
  });
  it('rechaza formato, repeticiones y secuencias', () => {
    expect(adminPinProblem('12345')).toMatch(/6 números/);
    expect(adminPinProblem('12a456')).toMatch(/6 números/);
    for (const p of ['000000', '123456', '654321', '121212', '123123'])
      expect(adminPinProblem(p), p).not.toBeNull();
  });
});
