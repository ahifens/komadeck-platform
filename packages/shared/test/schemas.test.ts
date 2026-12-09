import { describe, expect, it } from 'vitest';
import {
  businessCreateSchema,
  contactFormSchema,
  looksLikeBot,
  signUpSchema,
  slugify,
  HONEYPOT_FIELD,
} from '../src/schemas';
import { resolveImageUrl, createKomaClient } from '../src/supabase';

describe('slugify', () => {
  it('quita tildes, eñes y símbolos', () => {
    expect(slugify('  Peluquería Ñandú & Cía. ')).toBe('peluqueria-nandu-cia');
    expect(slugify('Retrato ilustrado de Luna')).toBe('retrato-ilustrado-de-luna');
  });
});

describe('alta de negocio', () => {
  const valid = {
    name: 'Estudio Lumen',
    slug: 'estudio-lumen',
    sector: 'Ilustración',
    city: 'Valencia',
    contact_email: 'Hola@Lumen.es ',
  };
  it('acepta datos válidos y normaliza el email', () => {
    const r = businessCreateSchema.parse(valid);
    expect(r.contact_email).toBe('hola@lumen.es');
    expect(r.connected_networks).toEqual([]);
  });
  it('rechaza slugs reservados o mal formados', () => {
    expect(businessCreateSchema.safeParse({ ...valid, slug: 'privacidad' }).success).toBe(false);
    expect(businessCreateSchema.safeParse({ ...valid, slug: 'Con Espacios' }).success).toBe(false);
  });
  it('rechaza URLs de redes no válidas', () => {
    const r = businessCreateSchema.safeParse({
      ...valid,
      social_links: { instagram: 'no-es-url' },
    });
    expect(r.success).toBe(false);
  });
});

describe('registro', () => {
  it('exige contraseñas iguales y aceptar la privacidad', () => {
    const base = {
      fullName: 'Ana',
      email: 'ana@example.com',
      password: 'secreta123',
      confirmPassword: 'secreta123',
    };
    expect(signUpSchema.safeParse({ ...base, acceptTerms: true }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...base, acceptTerms: false }).success).toBe(false);
    const r = signUpSchema.safeParse({ ...base, confirmPassword: 'otra12345', acceptTerms: true });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Las contraseñas no coinciden');
  });
});

describe('formulario de contacto', () => {
  const base = {
    businessSlug: 'estudio-lumen',
    name: 'Marta',
    email: 'marta@example.com',
    message: 'Hola, quiero reformar mi cocina.',
    acceptPrivacy: true,
    startedAt: Date.now() - 10_000,
  };
  it('exige aceptar la política de privacidad', () => {
    expect(contactFormSchema.safeParse(base).success).toBe(true);
    expect(contactFormSchema.safeParse({ ...base, acceptPrivacy: false }).success).toBe(false);
  });
  it('rechaza el campo trampa relleno', () => {
    expect(contactFormSchema.safeParse({ ...base, [HONEYPOT_FIELD]: 'http://spam' }).success).toBe(
      false,
    );
  });
  it('detecta bots por campo trampa o por rapidez', () => {
    expect(looksLikeBot({ startedAt: Date.now() - 10_000 })).toBe(false);
    expect(looksLikeBot({ startedAt: Date.now() - 500 })).toBe(true);
    expect(looksLikeBot({ startedAt: Date.now() - 10_000, [HONEYPOT_FIELD]: 'x' })).toBe(true);
  });
});

describe('cliente de Supabase', () => {
  it('se niega a usar una clave secreta', () => {
    expect(() => createKomaClient('https://x.supabase.co', 'sb_secret_abc')).toThrow(
      /clave secreta/,
    );
    const fakeServiceJwt = `x.${btoa(JSON.stringify({ role: 'service_role' }))}.y`;
    expect(() => createKomaClient('https://x.supabase.co', fakeServiceJwt)).toThrow(
      /clave secreta/,
    );
  });

  it('resuelve URLs de imágenes', () => {
    const opts = { supabaseUrl: 'https://x.supabase.co/', webUrl: 'https://komadeck.app' };
    expect(resolveImageUrl('demo/a.jpg', opts)).toBe('https://komadeck.app/demo/a.jpg');
    expect(resolveImageUrl('b/w/a.jpg', opts)).toBe(
      'https://x.supabase.co/storage/v1/object/public/works/b/w/a.jpg',
    );
    expect(resolveImageUrl('https://cdn/x.jpg', opts)).toBe('https://cdn/x.jpg');
    expect(resolveImageUrl(null, opts)).toBeNull();
  });
});
