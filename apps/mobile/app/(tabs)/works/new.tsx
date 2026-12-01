import { Stack } from 'expo-router';
import { WorkEditor } from '@/features/works/WorkEditor';

export default function NewWorkScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Nuevo trabajo' }} />
      <WorkEditor />
    </>
  );
}
