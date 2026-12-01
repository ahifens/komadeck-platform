import { describe, expect, it } from 'vitest';
import {
  buildReplyEmail,
  extractReplyToken,
  htmlToText,
  parseEmailAddress,
  replyAddress,
  stripQuotedReply,
} from '../src/email';

describe('direcciones de respuesta', () => {
  const token = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6';
  it('se generan y se reconocen', () => {
    const addr = replyAddress(token, 'respuestas.ejemplo.com');
    expect(addr).toBe(`reply+${token}@respuestas.ejemplo.com`);
    expect(extractReplyToken(['otra@x.com', `Estudio <${addr.toUpperCase()}>`])).toBe(token);
    expect(extractReplyToken(['hola@x.com'])).toBeNull();
  });
  it('extrae el email del remitente', () => {
    expect(parseEmailAddress('Marta Peña <Marta@Example.com>')).toBe('marta@example.com');
    expect(parseEmailAddress(' ane@example.com ')).toBe('ane@example.com');
  });
});

describe('stripQuotedReply', () => {
  it('quita la cita de Gmail en español (en dos líneas)', () => {
    const text =
      'Perfecto, el martes me va bien.\n\nEl lun, 1 dic 2026 a las 10:00, Estudio Lumen <reply+abc@x.com>\nescribió:\n> ¿Te va bien el martes?';
    expect(stripQuotedReply(text)).toBe('Perfecto, el martes me va bien.');
  });
  it('quita la cita en inglés, líneas con > y firmas de móvil', () => {
    expect(stripQuotedReply('Great!\nOn Mon, Dec 1, 2026 at 10:00 AM Lumen wrote:\n> old')).toBe(
      'Great!',
    );
    expect(stripQuotedReply('Sí\n> antes\nEnviado desde mi iPhone')).toBe('Sí');
  });
  it('quita cabeceras de Outlook', () => {
    expect(
      stripQuotedReply('Gracias\n\n________________________________\nDe: Lumen\nEnviado: lunes'),
    ).toBe('Gracias');
  });
  it('si todo es cita, devuelve el texto original', () => {
    expect(stripQuotedReply('> solo cita')).toBe('> solo cita');
  });
});

describe('correo de respuesta', () => {
  it('escapa el HTML del mensaje (sin inyección)', () => {
    const { html, text } = buildReplyEmail({
      businessName: 'Lumen <b>',
      body: 'Hola <script>x</script>\n\nAdiós',
      publicUrl: 'https://k.app/lumen',
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('Hola &lt;script&gt;');
    expect(html).toContain('Lumen &lt;b&gt;');
    expect(text).toContain('Hola <script>x</script>');
    expect(text.endsWith('https://k.app/lumen')).toBe(true);
  });
  it('convierte HTML a texto', () => {
    expect(htmlToText('<p>Hola&nbsp;<b>Marta</b></p><style>p{}</style><div>Adiós</div>')).toBe(
      'Hola Marta\nAdiós',
    );
  });
});
