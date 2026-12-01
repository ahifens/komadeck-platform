// Copia los esquemas Zod y tipos de packages/shared dentro de las Edge Functions,
// añadiendo la extensión .ts que exige Deno. Uso: pnpm --filter @komadeck/db sync:shared
import { mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SRC = join(here, '../../packages/shared/src');
export const OUT = join(here, '../functions/_shared/komadeck');
const FOLDERS = ['schemas', 'types', 'email'];
const HEADER =
  '// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.\n';

/** Devuelve { rutaRelativa: contenido } de lo que debe haber en OUT. */
export function generate() {
  const files = {};
  for (const folder of FOLDERS) {
    for (const name of readdirSync(join(SRC, folder)).filter((f) => f.endsWith('.ts'))) {
      const code = readFileSync(join(SRC, folder, name), 'utf8').replace(
        /(from\s+['"])(\.{1,2}\/[^'"]+?)(['"])/g,
        (_m, a, path, b) => `${a}${path.endsWith('.ts') ? path : `${path}.ts`}${b}`,
      );
      files[`${folder}/${name}`] = HEADER + code;
    }
  }
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rmSync(OUT, { recursive: true, force: true });
  for (const [rel, content] of Object.entries(generate())) {
    mkdirSync(dirname(join(OUT, rel)), { recursive: true });
    writeFileSync(join(OUT, rel), content);
  }
  console.warn(`Sincronizado en ${OUT}`);
}
