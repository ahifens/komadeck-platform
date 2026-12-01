// Ejecuta `deno check` en cada Edge Function (cada una con su deno.json).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../functions');
let failed = 0;
for (const name of readdirSync(root).filter(
  (d) => !d.startsWith('_') && existsSync(join(root, d, 'index.ts')),
)) {
  try {
    execFileSync('deno', ['check', 'index.ts'], { cwd: join(root, name), stdio: 'inherit' });
  } catch {
    failed++;
    console.error(`✗ ${name}`);
  }
}
process.exit(failed ? 1 : 0);
