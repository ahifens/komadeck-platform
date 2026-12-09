import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import type { BusinessRole, BusinessRow } from '@komadeck/shared/types';
import { supabase } from '@/lib/supabase';
import { unregisterPush } from '@/lib/push';
import { mfaStep, type MfaStep } from '@/features/mfa/logic';

type AuthState = {
  /** true mientras se recupera la sesión guardada o se carga el negocio. */
  initializing: boolean;
  session: Session | null;
  business: BusinessRow | null;
  /** Rol en el equipo de la empresa (null si aún no pertenece a ninguna). */
  role: BusinessRole | null;
  /** Dueño o administrador: puede editar el negocio e invitar. */
  isManager: boolean;
  businessError: string | null;
  /** Verificación en dos pasos (obligatoria): 'enroll' activar, 'verify' pedir código, 'ok' hecho. */
  mfa: MfaStep | null;
  refreshMfa: () => Promise<void>;
  refreshBusiness: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [business, setBusiness] = useState<BusinessRow | null>(null);
  const [role, setRole] = useState<BusinessRole | null>(null);
  const [businessLoaded, setBusinessLoaded] = useState(false);
  const [businessError, setBusinessError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoaded(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const [mfa, setMfa] = useState<MfaStep | null>(null);
  const refreshMfa = useCallback(async () => {
    if (!session) return setMfa(null);
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    setMfa(error ? 'verify' : mfaStep(data.currentLevel, data.nextLevel));
  }, [session]);
  useEffect(() => {
    setMfa(null);
    void refreshMfa();
  }, [refreshMfa]);

  // Sin el segundo paso la RLS no deja ver el negocio: no se carga hasta entonces.
  const userId = mfa === 'ok' ? session?.user.id : undefined;

  const loadBusiness = useCallback(async () => {
    if (!userId) {
      setBusiness(null);
      setRole(null);
      setBusinessLoaded(true);
      return;
    }
    setBusinessError(null);
    // La empresa de su equipo (sea dueño o empleado). La RLS solo deja ver esa.
    const { data: member, error } = await supabase
      .from('business_members')
      .select('business_id, role')
      .eq('user_id', userId)
      .maybeSingle();
    let data: BusinessRow | null = null;
    if (!error && member) {
      const r = await supabase
        .from('businesses')
        .select('*')
        .eq('id', member.business_id)
        .maybeSingle();
      if (r.error) setBusinessError(r.error.message);
      data = r.data ?? null;
    }
    if (error) setBusinessError(error.message);
    setBusiness(data);
    setRole(data ? (member?.role ?? null) : null);
    setBusinessLoaded(true);
  }, [userId]);

  useEffect(() => {
    setBusinessLoaded(false);
    void loadBusiness();
  }, [loadBusiness]);

  // Al volver a la app se comprueba de nuevo el equipo: si alguien te ha expulsado,
  // dejas de ver el negocio al momento (la RLS ya lo impide en el servidor).
  useEffect(() => {
    if (!userId) return;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void loadBusiness();
    });
    return () => sub.remove();
  }, [userId, loadBusiness]);

  const queryClient = useQueryClient();
  const signOut = useCallback(async () => {
    await unregisterPush().catch(() => {});
    await supabase.auth.signOut();
    setBusiness(null);
    setRole(null);
    queryClient.clear(); // no dejar datos del negocio anterior en memoria
  }, [queryClient]);

  const value = useMemo<AuthState>(
    () => ({
      initializing: !sessionLoaded || (!!session && mfa === null) || (!!userId && !businessLoaded),
      session,
      business,
      role,
      isManager: role === 'owner' || role === 'admin',
      businessError,
      mfa,
      refreshMfa,
      refreshBusiness: loadBusiness,
      signOut,
    }),
    [
      sessionLoaded,
      userId,
      businessLoaded,
      session,
      business,
      role,
      businessError,
      mfa,
      refreshMfa,
      loadBusiness,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
