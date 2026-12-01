import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generate, OUT } from '../scripts/sync-shared.mjs';

describe('copia de packages/shared en las Edge Functions', () => {
  it('está sincronizada (si falla: pnpm sync:shared)', () => {
    for (const [rel, content] of Object.entries(generate())) {
      expect(readFileSync(join(OUT, rel), 'utf8'), rel).toBe(content);
    }
  });
});
