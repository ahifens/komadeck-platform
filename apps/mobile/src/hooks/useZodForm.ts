import { useCallback, useState } from 'react';
import type { z } from 'zod';

export type FieldErrors = Partial<Record<string, string>>;

/** Convierte los errores de Zod en { campo: primer mensaje }. */
export function zodFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_form';
    out[key] ??= issue.message;
  }
  return out;
}

/** Formulario mínimo con validación Zod (los mismos esquemas que el servidor). */
export function useZodForm<S extends z.ZodType>(schema: S, initial: Partial<z.input<S>>) {
  const [values, setValues] = useState<Partial<z.input<S>>>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});

  const setValue = useCallback(<K extends keyof z.input<S>>(key: K, value: z.input<S>[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => (e[key as string] ? { ...e, [key as string]: undefined } : e));
  }, []);

  /** Valida y devuelve los datos ya transformados, o null si hay errores. */
  const validate = useCallback((): z.output<S> | null => {
    const r = schema.safeParse(values);
    if (r.success) {
      setErrors({});
      return r.data;
    }
    setErrors(zodFieldErrors(r.error));
    return null;
  }, [schema, values]);

  return { values, setValue, setValues, errors, setErrors, validate };
}
