// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
import { z } from 'zod';
import { email } from './common.ts';
import { passwordProblems } from './password.ts';

const PERSONAL = 'No puede contener tu nombre ni tu email';

export const signInSchema = z.object({
  email,
  password: z.string().min(1, 'Escribe tu contraseña'),
});
export type SignInInput = z.infer<typeof signInSchema>;

/** Contraseña nueva (sin contexto personal; el alta añade nombre y email). */
export const passwordSchema = z.string().superRefine((p, ctx) => {
  for (const message of passwordProblems(p)) ctx.addIssue({ code: 'custom', message });
});

export const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Escribe tu nombre').max(80),
    email,
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { message: 'Tienes que aceptar la política de privacidad' }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  })
  .superRefine((d, ctx) => {
    if (passwordProblems(d.password, { email: d.email, name: d.fullName }).includes(PERSONAL))
      ctx.addIssue({ code: 'custom', message: PERSONAL, path: ['password'] });
  });
export type SignUpInput = z.infer<typeof signUpSchema>;

export const resetPasswordSchema = z.object({ email });
