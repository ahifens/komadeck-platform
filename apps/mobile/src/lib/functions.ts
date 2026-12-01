import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';

/** Llama a una Edge Function con la sesión del usuario y devuelve el error en español si falla. */
export async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = (await error.context.json().catch(() => ({}))) as { error?: string };
      throw new Error(payload.error ?? 'Algo ha fallado. Inténtalo de nuevo.');
    }
    throw error;
  }
  return data as T;
}
