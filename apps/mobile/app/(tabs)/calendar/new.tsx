import { Stack, useLocalSearchParams } from 'expo-router';
import { DeadlineEditor } from '@/features/calendar/DeadlineEditor';

export default function NewDeadlineScreen() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: 'Nuevo plazo' }} />
      <DeadlineEditor defaultDate={date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined} />
    </>
  );
}
