import { cleanCode, groupSecret, mfaStep, svgFromDataUri } from '@/features/mfa/logic';

describe('verificación en dos pasos: lógica', () => {
  it('decide el paso según el nivel de la sesión', () => {
    expect(mfaStep('aal1', 'aal1')).toBe('enroll');
    expect(mfaStep('aal1', 'aal2')).toBe('verify');
    expect(mfaStep('aal2', 'aal2')).toBe('ok');
    expect(mfaStep(null, null)).toBe('enroll');
  });
  it('limpia el código y agrupa la clave', () => {
    expect(cleanCode(' 123 456 7')).toBe('123456');
    expect(groupSecret('ABCDEFGHIJKL')).toBe('ABCD EFGH IJKL');
  });
  it('extrae el SVG del QR', () => {
    expect(svgFromDataUri('data:image/svg+xml;utf-8,%3Csvg%3E%3C/svg%3E')).toBe('<svg></svg>');
    expect(svgFromDataUri('data:image/svg+xml;utf-8,<svg></svg>')).toBe('<svg></svg>');
    expect(svgFromDataUri(`data:image/svg+xml;base64,${btoa('<svg/>')}`)).toBe('<svg/>');
  });
});
