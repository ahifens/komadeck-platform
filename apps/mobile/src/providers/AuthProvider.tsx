import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import type { BusinessRow } from '@komadeck/shared/types';
import { supabase } from '@/lib/supabase';
import { unregisterPush } from '@/lib/push';

type AuthState = {
  /** true mientras se recupera la sesión guardada o se carga el negocio. */
  initializing: boolean;
  session: Session | null;
  business: BusinessRow | null;
  businessError: string | null;
  refreshBusiness: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [business, setBusiness] = useState<BusinessRow | null>(null);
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

  const userId = session?.user.id;

  const loadBusiness = useCallback(async () => {
    if (!userId) {
      setBusiness(null);
      setBusinessLoaded(true);
      return;
    }
    setBusinessError(null);
    const { data, error } = await supabase
      .from('businesses')
      .select('*')
      .eq('owner_id', userId)
      .maybeSingle();
    if (error) setBusinessError(error.message);
    setBusiness(data ?? null);
    setBusinessLoaded(true);
  }, [userId]);

  useEffect(() => {
    setBusinessLoaded(false);
    void loadBusiness();
  }, [loadBusiness]);

  const queryClient = useQueryClient();
  const signOut = useCallback(async () => {
    await unregisterPush().catch(() => {});
    await supabase.auth.signOut();
    setBusiness(null);
    queryClient.clear(); // no dejar datos del negocio anterior en memoria
  }, [queryClient]);

  const value = useMemo<AuthState>(
    () => ({
      initializing: !sessionLoaded || (!!userId && !businessLoaded),
      session,
      business,
      businessError,
      refreshBusiness: loadBusiness,
      signOut,
    }),
    [
      sessionLoaded,
      userId,
      businessLoaded,
      session,
      business,
      businessError,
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
