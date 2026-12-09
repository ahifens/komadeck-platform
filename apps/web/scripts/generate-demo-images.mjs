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

/** Lámina de acuarela enmarcada en la pared: retrato sencillo de un perro. */
function dogPortrait({ w, h, seed }) {
  const r = rng(seed);
  const fx = w * 0.3,
    fy = h * 0.1,
    fw = w * 0.4,
    fh = h * 0.72;
  const cx = fx + fw / 2,
    cy = fy + fh * 0.52;
  const blobs = Array.from(
    { length: 7 },
    () =>
      `<circle cx="${(fx + 40 + r() * (fw - 80)).toFixed(0)}" cy="${(fy + 40 + r() * (fh - 80)).toFixed(0)}" r="${(40 + r() * 90).toFixed(0)}" fill="#F2B38A" opacity="${(0.12 + r() * 0.12).toFixed(2)}"/>`,
  ).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="#EAE4F0"/>
  <rect y="${h * 0.88}" width="${w}" height="${h * 0.12}" fill="#D8CFE0"/>
  <rect x="${fx - 24}" y="${fy - 24}" width="${fw + 48}" height="${fh + 48}" rx="6" fill="#3A2A4F"/>
  <rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="#FBF8F2"/>
  ${blobs}
  <path d="M${cx - 150} ${cy - 120} L${cx - 210} ${cy + 40} L${cx - 110} ${cy - 10}Z" fill="#7A4A2E"/>
  <path d="M${cx + 150} ${cy - 120} L${cx + 210} ${cy + 40} L${cx + 110} ${cy - 10}Z" fill="#7A4A2E"/>
  <ellipse cx="${cx}" cy="${cy}" rx="160" ry="170" fill="#C98A55"/>
  <ellipse cx="${cx}" cy="${cy + 80}" rx="95" ry="80" fill="#F3DCC0"/>
  <circle cx="${cx - 60}" cy="${cy - 30}" r="16" fill="#2A1C14"/><circle cx="${cx + 60}" cy="${cy - 30}" r="16" fill="#2A1C14"/>
  <circle cx="${cx - 55}" cy="${cy - 36}" r="5" fill="#fff"/><circle cx="${cx + 65}" cy="${cy - 36}" r="5" fill="#fff"/>
  <ellipse cx="${cx}" cy="${cy + 45}" rx="30" ry="22" fill="#2A1C14"/>
  <path d="M${cx} ${cy + 66} q-30 36 -60 10 M${cx} ${cy + 66} q30 36 60 10" stroke="#2A1C14" stroke-width="7" fill="none" stroke-linecap="round"/>
  <path d="M${cx - 90} ${cy + 160} q90 40 180 0" stroke="#FF2E93" stroke-width="16" fill="none" stroke-linecap="round"/>
  ${badge(w, h)}
</svg>`;
}

/** Papel de algodón con aguadas y pinceladas. */
function watercolorPaper({ w, h, seed, tones }) {
  const r = rng(seed);
  let wash = '';
  for (let i = 0; i < 14; i++)
    wash += `<ellipse cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" rx="${(80 + r() * 260).toFixed(0)}" ry="${(60 + r() * 200).toFixed(0)}" fill="${tones[i % tones.length]}" opacity="${(0.1 + r() * 0.18).toFixed(2)}"/>`;
  let strokes = '';
  for (let i = 0; i < 6; i++) {
    const x = r() * w * 0.8,
      y = r() * h;
    strokes += `<path d="M${x.toFixed(0)} ${y.toFixed(0)} q${(80 + r() * 120).toFixed(0)} ${(-60 + r() * 120).toFixed(0)} ${(200 + r() * 200).toFixed(0)} ${(-40 + r() * 80).toFixed(0)}" stroke="${tones[i % tones.length]}" stroke-opacity="0.55" stroke-width="${(10 + r() * 24).toFixed(0)}" fill="none" stroke-linecap="round"/>`;
  }
  let grain = '';
  for (let i = 0; i < 400; i++)
    grain += `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="1.4" fill="#8C8578" opacity="0.18"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="#FAF6EE"/>${wash}${strokes}${grain}${badge(w, h)}</svg>`;
}

/** Tazas de gres esmaltadas en una balda, con golondrinas pintadas. */
function mugs({ w, h, seed }) {
  const r = rng(seed);
  const shelf = h * 0.72;
  const glazes = ['#2F5D8C', '#3C6E9E', '#24496F'];
  let items = '';
  for (let i = 0; i < 3; i++) {
    const mw = w * 0.17,
      mh = h * (0.3 + r() * 0.05);
    const x = w * (0.16 + i * 0.25),
      y = shelf - mh;
    const g = glazes[i];
    items += `<path d="M${x + mw} ${y + mh * 0.25} c${mw * 0.45} 0 ${mw * 0.45} ${mh * 0.5} 0 ${mh * 0.5}" stroke="${g}" stroke-width="${mw * 0.12}" fill="none"/>
    <rect x="${x}" y="${y}" width="${mw}" height="${mh}" rx="${mw * 0.12}" fill="${g}"/>
    <rect x="${x}" y="${y + mh * 0.78}" width="${mw}" height="${mh * 0.22}" rx="${mw * 0.1}" fill="#D9C6A5"/>
    <ellipse cx="${x + mw / 2}" cy="${y}" rx="${mw / 2}" ry="${mh * 0.05}" fill="#1B3550"/>
    <path d="M${x + mw * 0.28} ${y + mh * 0.38} l${mw * 0.12} ${mh * 0.08} l${mw * 0.12} -${mh * 0.08} M${x + mw * 0.5} ${y + mh * 0.55} l${mw * 0.1} ${mh * 0.06} l${mw * 0.1} -${mh * 0.06}" stroke="#F4EDE0" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="#EFE9E1"/>
  <rect y="${shelf}" width="${w}" height="${h * 0.05}" fill="#B98B5E"/>
  <rect y="${shelf + h * 0.05}" width="${w}" height="${h}" fill="#E2D9CD"/>
  ${items}${badge(w, h)}</svg>`;
}

/** Boceto de portada: bosque de noche con luna y una figura. */
function nightCover({ w, h, seed }) {
  const r = rng(seed);
  let trees = '';
  for (let i = 0; i < 26; i++) {
    const x = r() * w,
      th = h * (0.25 + r() * 0.35),
      tw = th * 0.35,
      base = h * (0.82 + r() * 0.1);
    trees += `<polygon points="${x},${base - th} ${x - tw / 2},${base} ${x + tw / 2},${base}" fill="${r() > 0.5 ? '#1E2A4A' : '#24335A'}"/>`;
  }
  let stars = '';
  for (let i = 0; i < 60; i++)
    stars += `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() * h * 0.5).toFixed(0)}" r="${(1 + r() * 2.5).toFixed(1)}" fill="#F8F9FA" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140E2E"/><stop offset="1" stop-color="#3B2A6B"/></linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#sky)"/>${stars}
  <circle cx="${w * 0.72}" cy="${h * 0.24}" r="${h * 0.09}" fill="#FFE9B8"/>
  ${trees}
  <rect y="${h * 0.9}" width="${w}" height="${h * 0.1}" fill="#111A33"/>
  <circle cx="${w * 0.5}" cy="${h * 0.66}" r="${h * 0.035}" fill="#FF6B00"/>
  <path d="M${w * 0.5} ${h * 0.7} l-${h * 0.05} ${h * 0.16} h${h * 0.1}Z" fill="#FF2E93"/>
  ${badge(w, h)}</svg>`;
}

/** Portada del estudio: paisaje en acuarela con sol y colinas. */
function landscape({ w, h, seed }) {
  const r = rng(seed);
  const hill = (y, c, a) => {
    let d = `M0 ${h} L0 ${y}`;
    for (let x = 0; x <= w; x += 120)
      d += ` L${x} ${(y + Math.sin(x / (180 + r() * 60)) * a).toFixed(0)}`;
    return `<path d="${d} L${w} ${h}Z" fill="${c}"/>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="#FBEFE6"/>
  <circle cx="${w * 0.7}" cy="${h * 0.32}" r="${h * 0.16}" fill="#FFB27A" opacity="0.9"/>
  ${hill(h * 0.55, '#F2A3BE', 40)}${hill(h * 0.68, '#D9578C', 50)}${hill(h * 0.82, '#6B3A7A', 30)}
  ${badge(w, h)}</svg>`;
}

function logo(letter, bg, fg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
  <rect width="400" height="400" rx="200" fill="${bg}"/>
  <text x="200" y="262" text-anchor="middle" font-family="DejaVu Serif, serif" font-weight="700" font-size="200" fill="${fg}">${letter}</text></svg>`;
}

const jobs = {
  'lumen-1.jpg': dogPortrait({ w: 1600, h: 1200, seed: 11 }),
  'lumen-2.jpg': watercolorPaper({
    w: 1200,
    h: 1600,
    seed: 12,
    tones: ['#C98A55', '#F2B38A', '#7A4A2E'],
  }),
  'lumen-3.jpg': mugs({ w: 1600, h: 1200, seed: 13 }),
  'lumen-4.jpg': nightCover({ w: 1600, h: 1200, seed: 14 }),
  'lumen-cover.jpg': landscape({ w: 2400, h: 1000, seed: 15 }),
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
await sharp(Buffer.from(logo('L', '#6B3A7A', '#F8F9FA')))
  .png()
  .toFile(join(out, 'lumen-logo.png'));
await sharp(Buffer.from(logo('R', '#5B3A26', '#F8F9FA')))
  .png()
  .toFile(join(out, 'roble-logo.png'));
console.warn(`Imágenes demo generadas en ${out}`);
