import { Stack, useLocalSearchParams } from 'expo-router';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useWork } from '@/api/works';
import { WorkEditor } from '@/features/works/WorkEditor';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';

export default function EditWorkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { business } = useAuth();
  const work = useWork(business!.id, id);

  return (
    <>
      <Stack.Screen options={{ title: 'Editar trabajo' }} />
      {work.isPending ? (
        <LoadingState />
      ) : work.isError ? (
        <Screen scroll={false}>
          <ErrorState message={friendlyError(work.error)} onRetry={() => work.refetch()} />
        </Screen>
      ) : !work.data ? (
        <Screen scroll={false}>
          <EmptyState
            title="Este trabajo ya no existe"
            description="Puede que lo hayas borrado desde otro dispositivo."
          />
        </Screen>
      ) : (
        <WorkEditor key={work.data.id} existing={work.data} />
      )}
    </>
  );
}
