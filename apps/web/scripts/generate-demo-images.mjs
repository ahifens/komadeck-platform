// Genera las imágenes de DEMOSTRACIÓN (abstractas, con sello "DEMO") usadas por supabase/seed.sql.
// Uso: node scripts/generate-demo-images.mjs
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '../public/demo');
mkdirSync(out, { recursive: true });

function rng(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const badge = (w, h) => `
  <g transform="translate(${w - 150}, ${h - 70})">
    <rect width="122" height="44" rx="22" fill="#140E2E" opacity="0.85"/>
    <text x="61" y="29" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="18" fill="#F8F9FA" letter-spacing="3">DEMO</text>
  </g>`;

/** Estancia luminosa: pared, suelo, ventana con luz y muebles geométricos. */
function interior({ w, h, seed, wall, floor, accent, wood }) {
  const r = rng(seed);
  const horizon = h * (0.6 + r() * 0.08);
  const winX = w * (0.12 + r() * 0.4);
  const winW = w * 0.28;
  const sofaX = w * (0.35 + r() * 0.2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${wall[0]}"/><stop offset="1" stop-color="${wall[1]}"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${floor[0]}"/><stop offset="1" stop-color="${floor[1]}"/></linearGradient>
    <linearGradient id="light" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF8E7" stop-opacity="0.9"/><stop offset="1" stop-color="#FFF8E7" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="${w}" height="${horizon}" fill="url(#wall)"/>
  <rect y="${horizon}" width="${w}" height="${h - horizon}" fill="url(#floor)"/>
  <rect x="${winX}" y="${h * 0.12}" width="${winW}" height="${horizon - h * 0.2}" rx="8" fill="#FDFBF5" stroke="${wood}" stroke-width="10"/>
  <line x1="${winX + winW / 2}" y1="${h * 0.12}" x2="${winX + winW / 2}" y2="${horizon - h * 0.08}" stroke="${wood}" stroke-width="6"/>
  <polygon points="${winX},${horizon - h * 0.08} ${winX + winW},${horizon - h * 0.08} ${winX + winW * 1.9},${h} ${winX + winW * 0.2},${h}" fill="url(#light)" opacity="0.55"/>
  <rect x="${sofaX}" y="${horizon - h * 0.13}" width="${w * 0.34}" height="${h * 0.15}" rx="26" fill="${accent}"/>
  <rect x="${sofaX + 20}" y="${horizon - h * 0.2}" width="${w * 0.34 - 40}" height="${h * 0.1}" rx="22" fill="${accent}" opacity="0.85"/>
  <rect x="${sofaX - w * 0.12}" y="${horizon - h * 0.06}" width="${w * 0.1}" height="${h * 0.06}" rx="10" fill="${wood}"/>
  <circle cx="${w * 0.86}" cy="${horizon - h * 0.22}" r="${h * 0.09}" fill="#5E7C4E" opacity="0.9"/>
  <rect x="${w * 0.84}" y="${horizon - h * 0.14}" width="${w * 0.04}" height="${h * 0.14}" rx="6" fill="${wood}"/>
  <ellipse cx="${w * 0.5}" cy="${horizon + (h - horizon) * 0.55}" rx="${w * 0.28}" ry="${(h - horizon) * 0.25}" fill="#000" opacity="0.06"/>
  ${badge(w, h)}
</svg>`;
}

/** Madera: veta ondulada con nudos. */
function woodgrain({ w, h, seed, base, line }) {
  const r = rng(seed);
  let paths = '';
  for (let y = -40; y < h + 40; y += 14 + r() * 10) {
    const a = 6 + r() * 18;
    const f = 0.004 + r() * 0.004;
    let d = `M0 ${y}`;
    for (let x = 0; x <= w; x += 40) d += ` L${x} ${(y + Math.sin(x * f + y) * a).toFixed(1)}`;
    paths += `<path d="${d}" stroke="${line}" stroke-opacity="${(0.25 + r() * 0.4).toFixed(2)}" stroke-width="${(1 + r() * 3).toFixed(1)}" fill="none"/>`;
  }
  let knots = '';
  for (let i = 0; i < 3; i++) {
    const cx = r() * w,
      cy = r() * h;
    for (let k = 1; k < 6; k++)
      knots += `<ellipse cx="${cx}" cy="${cy}" rx="${k * 14}" ry="${k * 6}" stroke="${line}" stroke-opacity="0.35" fill="none" stroke-width="2"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${base[0]}"/><stop offset="1" stop-color="${base[1]}"/></linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>${paths}${knots}${badge(w, h)}</svg>`;
}

/** Mueble sobre fondo neutro. */
function furniture({ w, h, seed, bg, wood, kind }) {
  const r = rng(seed);
  const floorY = h * 0.78;
  const piece =
    kind === 'table'
      ? `<rect x="${w * 0.15}" y="${h * 0.42}" width="${w * 0.7}" height="${h * 0.06}" rx="10" fill="${wood}"/>
         <polygon points="${w * 0.25},${h * 0.48} ${w * 0.3},${h * 0.48} ${w * 0.36},${floorY} ${w * 0.31},${floorY}" fill="${wood}"/>
         <polygon points="${w * 0.3},${h * 0.48} ${w * 0.25},${h * 0.48} ${w * 0.19},${floorY} ${w * 0.24},${floorY}" fill="${wood}"/>
         <polygon points="${w * 0.7},${h * 0.48} ${w * 0.75},${h * 0.48} ${w * 0.81},${floorY} ${w * 0.76},${floorY}" fill="${wood}"/>
         <polygon points="${w * 0.75},${h * 0.48} ${w * 0.7},${h * 0.48} ${w * 0.64},${floorY} ${w * 0.69},${floorY}" fill="${wood}"/>`
      : `<rect x="${w * 0.27}" y="${h * 0.3}" width="${w * 0.46}" height="${floorY - h * 0.34}" rx="12" fill="${wood}"/>
         ${[0, 1, 2]
           .map(
             (
               i,
             ) => `<rect x="${w * 0.3}" y="${h * 0.33 + (i * (floorY - h * 0.4)) / 3}" width="${w * 0.4}" height="${(floorY - h * 0.46) / 3}" rx="8" fill="#000" opacity="0.12"/>
         <circle cx="${w * 0.5}" cy="${h * 0.33 + (i * (floorY - h * 0.4)) / 3 + (floorY - h * 0.46) / 6}" r="9" fill="#D9B36C"/>`,
           )
           .join('')}
         <rect x="${w * 0.29}" y="${floorY - h * 0.04}" width="14" height="${h * 0.04}" fill="${wood}"/><rect x="${w * 0.69}" y="${floorY - h * 0.04}" width="14" height="${h * 0.04}" fill="${wood}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="${bg[0]}"/>
  <rect y="${floorY}" width="${w}" height="${h - floorY}" fill="${bg[1]}"/>
  <ellipse cx="${w / 2}" cy="${floorY + 6}" rx="${w * 0.36}" ry="18" fill="#000" opacity="${(0.1 + r() * 0.05).toFixed(2)}"/>
  ${piece}${badge(w, h)}</svg>`;
}

function logo(letter, bg, fg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
  <rect width="400" height="400" rx="200" fill="${bg}"/>
  <text x="200" y="262" text-anchor="middle" font-family="DejaVu Serif, serif" font-weight="700" font-size="200" fill="${fg}">${letter}</text></svg>`;
}

const lumen = { wall: ['#F3E9DC', '#E8D8C3'], floor: ['#D7BFA0', '#C4A47E'], wood: '#A47148' };
const jobs = {
  'lumen-1.jpg': interior({ w: 1600, h: 1200, seed: 11, ...lumen, accent: '#E9E2D5' }),
  'lumen-2.jpg': woodgrain({
    w: 1200,
    h: 1600,
    seed: 12,
    base: ['#CFC8BE', '#B9B1A6'],
    line: '#8E867B',
  }),
  'lumen-3.jpg': interior({
    w: 1600,
    h: 1200,
    seed: 13,
    wall: ['#F6EFE6', '#EADFCF'],
    floor: ['#E6E2DA', '#CFCAC0'],
    wood: '#7A5236',
    accent: '#3F6E6A',
  }),
  'lumen-4.jpg': interior({
    w: 1600,
    h: 1200,
    seed: 14,
    wall: ['#EFE4D6', '#E3D2BD'],
    floor: ['#CDB396', '#B8977A'],
    wood: '#8B6447',
    accent: '#D8C3A5',
  }),
  'lumen-cover.jpg': interior({ w: 2400, h: 1000, seed: 15, ...lumen, accent: '#E9E2D5' }),
  'roble-1.jpg': furniture({
    w: 1600,
    h: 1200,
    seed: 21,
    bg: ['#EEEAE4', '#DCD5CB'],
    wood: '#5B3A26',
    kind: 'table',
  }),
  'roble-2.jpg': woodgrain({
    w: 1200,
    h: 1600,
    seed: 22,
    base: ['#6B4430', '#4E2F1F'],
    line: '#2E1A10',
  }),
  'roble-3.jpg': furniture({
    w: 1600,
    h: 1200,
    seed: 23,
    bg: ['#E9E5DF', '#D3CABD'],
    wood: '#8A5A3B',
    kind: 'dresser',
  }),
  'roble-cover.jpg': woodgrain({
    w: 2400,
    h: 1000,
    seed: 24,
    base: ['#9C6B48', '#7A4E31'],
    line: '#4A2C19',
  }),
};

for (const [name, svg] of Object.entries(jobs)) {
  await sharp(Buffer.from(svg)).jpeg({ quality: 82, mozjpeg: true }).toFile(join(out, name));
}
await sharp(Buffer.from(logo('L', '#3F6E6A', '#F8F9FA')))
  .png()
  .toFile(join(out, 'lumen-logo.png'));
await sharp(Buffer.from(logo('R', '#5B3A26', '#F8F9FA')))
  .png()
  .toFile(join(out, 'roble-logo.png'));
console.warn(`Imágenes demo generadas en ${out}`);
