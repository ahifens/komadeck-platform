import { EmptyState, Screen } from '@/components/ui';

export default function WorksScreen() {
  return (
    <Screen scroll={false} edges={['top']}>
      <EmptyState
        icon="images-outline"
        title="Tus trabajos"
        description="Aquí podrás subir fotos de tus trabajos y publicarlos en tu web y redes."
      />
    </Screen>
  );
}
