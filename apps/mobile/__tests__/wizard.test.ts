import {
  suggestSlug,
  toBusinessInsert,
  validateStep,
  wizardSteps,
} from '@/features/onboarding/wizard';

const basics = {
  name: 'Peluquería Ñandú',
  slug: 'peluqueria-nandu',
  sector: 'Peluquería y estética',
  city: 'Sevilla',
};

describe('asistente de alta', () => {
  it('tiene 4 pasos y termina en el resumen', () => {
    expect(wizardSteps.map((s) => s.key)).toEqual(['basics', 'profile', 'contact', 'review']);
  });

  it('sugiere el slug a partir del nombre', () => {
    expect(suggestSlug('Peluquería Ñandú')).toBe('peluqueria-nandu');
  });

  it('valida solo los campos del paso actual', () => {
    expect(validateStep(0, {})).toMatchObject({
      name: expect.any(String),
      slug: expect.any(String),
    });
    expect(validateStep(0, basics)).toBeNull();
    expect(validateStep(1, {})).toBeNull(); // todo opcional
    expect(validateStep(2, { contact_email: 'no-es-email' })).toMatchObject({
      contact_email: 'Escribe un email válido',
    });
    expect(validateStep(0, { ...basics, slug: 'aviso-legal' })).toMatchObject({
      slug: 'Esa dirección está reservada, elige otra',
    });
  });

  it('prepara el insert limpiando redes vacías', () => {
    const row = toBusinessInsert(
      {
        ...basics,
        contact_email: 'Hola@Nandu.es',
        tagline: '',
        social_links: { instagram: 'https://instagram.com/nandu', facebook: '' },
        connected_networks: ['instagram'],
      },
      'user-1',
    );
    expect(row).toMatchObject({
      owner_id: 'user-1',
      contact_email: 'hola@nandu.es',
      tagline: null,
      social_links: { instagram: 'https://instagram.com/nandu' },
      connected_networks: ['instagram'],
    });
  });
});
