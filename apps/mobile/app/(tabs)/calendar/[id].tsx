import { Stack, useLocalSearchParams } from 'expo-router';
import { ErrorState, LoadingState } from '@/components/ui';
import { useDeadline } from '@/api/calendar';
import { DeadlineEditor } from '@/features/calendar/DeadlineEditor';
import { friendlyError } from '@/lib/errors';

export default function EditDeadlineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useDeadline(id);
  return (
    <>
      <Stack.Screen options={{ title: 'Plazo' }} />
      {q.isPending ? (
        <LoadingState label="Cargando plazo…" />
      ) : q.isError ? (
        <ErrorState message={friendlyError(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <DeadlineEditor key={q.data.updated_at} initial={q.data} />
      )}
    </>
  );
}
