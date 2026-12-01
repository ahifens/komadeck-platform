import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { komaMarkSvg } from '@komadeck/shared/brand';
import { palette } from '@komadeck/shared/tokens';

export const ogSize = { width: 1200, height: 630 };

const fonts = Promise.all([
  readFile(join(process.cwd(), 'assets/og/space-grotesk-latin-700-normal.woff')),
  readFile(join(process.cwd(), 'assets/og/inter-latin-400-normal.woff')),
]);

const mark = `data:image/svg+xml;base64,${Buffer.from(komaMarkSvg('color', 'og')).toString('base64')}`;

/** Tarjeta Open Graph con la identidad de KomaDeck. */
export async function renderOg({
  title,
  subtitle,
  eyebrow,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
}) {
  const [display, body] = await fonts;
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: palette.off,
        padding: 72,
        fontFamily: 'Inter',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={mark} width={72} height={72} alt="" />
        <div
          style={{ display: 'flex', fontFamily: 'Space Grotesk', fontSize: 40, color: palette.ink }}
        >
          Koma<span style={{ color: palette.pinkText }}>Deck</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {eyebrow ? <div style={{ fontSize: 30, color: palette.inkMuted }}>{eyebrow}</div> : null}
        <div
          style={{
            fontFamily: 'Space Grotesk',
            fontSize: title.length > 40 ? 64 : 84,
            lineHeight: 1.05,
            color: palette.ink,
            letterSpacing: -2,
          }}
        >
          {title}
        </div>
        {subtitle ? <div style={{ fontSize: 34, color: palette.inkMuted }}>{subtitle}</div> : null}
      </div>
      <div
        style={{
          display: 'flex',
          height: 14,
          borderRadius: 999,
          backgroundImage: `linear-gradient(90deg, ${palette.pink}, ${palette.orange})`,
        }}
      />
    </div>,
    {
      ...ogSize,
      fonts: [
        { name: 'Space Grotesk', data: display, weight: 700, style: 'normal' },
        { name: 'Inter', data: body, weight: 400, style: 'normal' },
      ],
    },
  );
}
