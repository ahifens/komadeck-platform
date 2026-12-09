import { Screen, Text, Button } from '@/components/ui';
import { MfaEnroll } from '@/features/mfa/MfaEnroll';
import { MfaVerify } from '@/features/mfa/MfaVerify';
import { useAuth } from '@/providers/AuthProvider';

/** Verificación en dos pasos obligatoria: activarla la primera vez, y el código en cada inicio. */
export default function MfaScreen() {
  const { mfa, refreshMfa, signOut } = useAuth();
  const enrolling = mfa === 'enroll';
  return (
    <Screen>
      <Text variant="h2">{enrolling ? 'Protege tu cuenta' : 'Verificación en dos pasos'}</Text>
      <Text muted>
        {enrolling
          ? 'En KomaDeck guardas clientes, mensajes y encargos. Por eso la verificación en dos pasos es obligatoria: además de tu contraseña, te pediremos un código de tu móvil.'
          : 'Por seguridad, confirma que eres tú con el código de tu app de códigos.'}
      </Text>
      {enrolling ? (
        <MfaEnroll friendlyName="Móvil" onDone={refreshMfa} />
      ) : (
        <MfaVerify onDone={refreshMfa} />
      )}
      <Button title="Cerrar sesión" variant="ghost" onPress={() => void signOut()} />
    </Screen>
  );
}
