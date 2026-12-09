import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

/** Crea una base de datos en memoria con stubs de Supabase + migraciones (+ seed opcional). */
export async function createTestDb({ seed = true } = {}) {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(readFileSync(join(root, 'tests/supabase-stubs.sql'), 'utf8'));
  const migrations = readdirSync(join(root, 'migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrations) {
    try {
      await db.exec(readFileSync(join(root, 'migrations', file), 'utf8'));
    } catch (e) {
      throw new Error(`Fallo en la migración ${file}: ${(e as Error).message}`, { cause: e });
    }
  }
  if (seed) await db.exec(readFileSync(join(root, 'seed.sql'), 'utf8'));
  // Por defecto el panel de administración está desbloqueado (PIN 482916) para dueños y la
  // empleada (algunos tests la hacen administradora). admin-pin.test.ts prueba el bloqueo.
  if (seed)
    await db.exec(`
      insert into public.admin_pins (user_id, pin_hash, unlocked_until)
      select id, extensions.crypt('482916', extensions.gen_salt('bf', 4)), now() + interval '1 day'
      from auth.users where id in ('${IDS.lumenOwner}', '${IDS.robleOwner}', '${IDS.lumenEmployee}');
    `);
  return db;
}

export type Db = Awaited<ReturnType<typeof createTestDb>>;

type Actor =
  | { role: 'anon' }
  | { role: 'service_role' }
  | {
      role: 'authenticated';
      sub: string;
      isAnonymous?: boolean;
      email?: string;
      fullName?: string;
      /** Nivel de la sesión: 'aal2' (por defecto) = ha pasado la verificación en dos pasos. */
      aal?: 'aal1' | 'aal2';
      /** Métodos de autenticación del JWT (p. ej. el momento del código de dos pasos). */
      amr?: { method: string; timestamp: number }[];
    };

/**
 * Ejecuta `fn` dentro de una transacción con el rol y claims JWT indicados,
 * igual que hace PostgREST. La transacción se revierte siempre al final.
 */
export async function as<T>(db: Db, actor: Actor, fn: (q: Db['query']) => Promise<T>): Promise<T> {
  const claims =
    actor.role === 'authenticated'
      ? {
          sub: actor.sub,
          role: 'authenticated',
          is_anonymous: actor.isAnonymous ?? false,
          aal: actor.aal ?? (actor.isAnonymous ? 'aal1' : 'aal2'),
          amr: actor.amr,
          email: actor.email,
          user_metadata: actor.fullName ? { full_name: actor.fullName } : undefined,
        }
      : { role: actor.role };
  let result: T | undefined;
  await db
    .transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
      await tx.exec(`set local role ${actor.role}`);
      result = await fn(tx.query.bind(tx) as Db['query']);
      throw new Rollback();
    })
    .catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
  return result as T;
}

class Rollback extends Error {}

export const IDS = {
  lumenOwner: 'd0000000-0000-4000-8000-000000000001',
  robleOwner: 'd0000000-0000-4000-8000-000000000002',
  lumen: 'b0000000-0000-4000-8000-000000000001',
  roble: 'b0000000-0000-4000-8000-000000000002',
  lumenDraftWork: 'c0000000-0000-4000-8000-000000000003',
  lumenPublishedWork: 'c0000000-0000-4000-8000-000000000001',
  robleWork: 'c0000000-0000-4000-8000-000000000004',
  lumenChatConversation: '10000000-0000-4000-8000-000000000002',
  lumenEmailConversation: '10000000-0000-4000-8000-000000000001',
  lumenClientMarta: 'f0000000-0000-4000-8000-000000000001',
  lumenEmployee: 'd0000000-0000-4000-8000-000000000003',
} as const;
