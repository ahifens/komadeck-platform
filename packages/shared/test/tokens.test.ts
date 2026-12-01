import { describe, expect, it } from 'vitest';
import { brandGradient, contrastRatio, palette, semantic } from '../src/tokens';
import { komaMarkSvg } from '../src/brand';

describe('contraste de los tokens semánticos (WCAG AA ≥ 4.5:1)', () => {
  for (const [theme, c] of Object.entries(semantic)) {
    const pairs: [string, string, string][] = [
      ['text/background', c.text, c.background],
      ['text/surface', c.text, c.surface],
      ['textMuted/background', c.textMuted, c.background],
      ['textMuted/surface', c.textMuted, c.surface],
      ['accentText/background', c.accentText, c.background],
      ['accentText/surface', c.accentText, c.surface],
      ['secondaryText/background', c.secondaryText, c.background],
      ['onAccent/accent', c.onAccent, c.accent],
      ['danger/surface', c.danger, c.surface],
      ['success/surface', c.success, c.surface],
      ['warning/surface', c.warning, c.surface],
    ];
    for (const [name, fg, bg] of pairs) {
      it(`${theme}: ${name}`, () => expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5));
    }
  }

  it('el texto sobre el gradiente cumple en ambos extremos', () => {
    expect(contrastRatio(brandGradient.onGradient, brandGradient.from)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(brandGradient.onGradient, brandGradient.to)).toBeGreaterThanOrEqual(4.5);
  });

  it('documenta por qué no usamos blanco sobre rosa', () => {
    expect(contrastRatio(palette.white, palette.pink)).toBeLessThan(4.5);
  });
});

describe('logo', () => {
  it('genera SVG en las tres variantes', () => {
    for (const v of ['color', 'mono-dark', 'mono-light'] as const) {
      const svg = komaMarkSvg(v);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
    }
    expect(komaMarkSvg('color')).toContain('#00E5FF');
    expect(komaMarkSvg('mono-light')).not.toContain('linearGradient');
  });
});
