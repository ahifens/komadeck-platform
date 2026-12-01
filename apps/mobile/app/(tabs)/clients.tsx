import { EmptyState, Screen } from '@/components/ui';

export default function ClientsScreen() {
  return (
    <Screen scroll={false} edges={['top']}>
      <EmptyState
        icon="people-outline"
        title="Tus clientes"
        description="Aquí tendrás a tus clientes, su estado y todo su historial."
      />
    </Screen>
  );
}
