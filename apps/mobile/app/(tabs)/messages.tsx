import { EmptyState, Screen } from '@/components/ui';

export default function MessagesScreen() {
  return (
    <Screen scroll={false} edges={['top']}>
      <EmptyState
        icon="chatbubbles-outline"
        title="Tus mensajes"
        description="Aquí verás los mensajes del chat y los correos de tus clientes."
      />
    </Screen>
  );
}
