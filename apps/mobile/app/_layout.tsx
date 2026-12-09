import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { ThemeProvider, useTheme } from '@/theme';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { QueryProvider } from '@/providers/QueryProvider';
import { NotificationsProvider } from '@/providers/NotificationsProvider';
import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { isConfigured } from '@/lib/env';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryProvider>
          <AuthProvider>
            <RootNavigator />
          </AuthProvider>
        </QueryProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const t = useTheme();
  const { initializing, session, mfa, business, businessError, refreshBusiness } = useAuth();

  if (!isConfigured) {
    return (
      <Screen scroll={false}>
        <ErrorState message="Falta configurar Supabase. Copia apps/mobile/.env.example a .env y rellena la URL y la clave pública." />
      </Screen>
    );
  }
  if (initializing) {
    return (
      <Screen scroll={false}>
        <LoadingState />
      </Screen>
    );
  }
  if (session && mfa === 'ok' && businessError) {
    return (
      <Screen scroll={false}>
        <ErrorState message="No hemos podido cargar tu negocio." onRetry={refreshBusiness} />
      </Screen>
    );
  }

  const signedIn = !!session;
  // Verificación en dos pasos obligatoria antes de entrar al negocio.
  const verified = signedIn && mfa === 'ok';
  const hasBusiness = !!business;

  return (
    <NotificationsProvider>
      <StatusBar style={t.name === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: t.colors.background },
        }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !verified}>
          <Stack.Screen name="(mfa)" />
        </Stack.Protected>
        <Stack.Protected guard={verified && !hasBusiness}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={verified && hasBusiness}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Screen name="reset-password" options={{ presentation: 'modal' }} />
      </Stack>
    </NotificationsProvider>
  );
}
