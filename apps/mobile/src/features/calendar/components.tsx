import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DeadlineRow } from '@komadeck/shared/types';
import { UNASSIGNED_HEX } from '@komadeck/shared/types';
import { Card, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { deadlineStatus, longDate, personOf, statusLabels, type Person } from './logic';

/** Punto de color de una persona (siempre acompañado de su nombre). */
export function Dot({ hex, size = 10 }: { hex: string; size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: hex }}
    />
  );
}

/** Chip de filtro o selección con el color de la persona. */
export function PersonChip({
  label,
  hex,
  selected,
  onPress,
}: {
  label: string;
  hex?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        minHeight: 36,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: selected ? t.colors.borderStrong : t.colors.border,
        backgroundColor: selected ? t.colors.surface : 'transparent',
      }}
    >
      {hex ? <Dot hex={hex} /> : null}
      <Text variant="small" style={{ fontFamily: selected ? t.fonts.bodySemibold : undefined }}>
        {label}
      </Text>
    </Pressable>
  );
}

const statusTone = (s: ReturnType<typeof deadlineStatus>, t: ReturnType<typeof useTheme>) =>
  s === 'overdue'
    ? t.colors.danger
    : s === 'today' || s === 'soon'
      ? t.colors.warning
      : s === 'done'
        ? t.colors.success
        : t.colors.textMuted;

/** Fila de un plazo: barra con el color de la persona, estado y casilla de hecho. */
export function DeadlineItem({
  item,
  persons,
  today,
  showDate,
  onPress,
  onToggle,
}: {
  item: DeadlineRow;
  persons: Person[];
  today: string;
  showDate?: boolean;
  onPress: () => void;
  onToggle: () => void;
}) {
  const t = useTheme();
  const p = personOf(persons, item.assignee_id);
  const status = deadlineStatus(item, today);
  return (
    <Card style={{ padding: 0, flexDirection: 'row', overflow: 'hidden' }}>
      <View style={{ width: 6, backgroundColor: p?.hex ?? UNASSIGNED_HEX }} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Abrir plazo ${item.title}`}
        onPress={onPress}
        style={{ flex: 1, padding: 14, gap: 2 }}
      >
        <Text
          variant="bodyStrong"
          numberOfLines={2}
          style={item.done ? { textDecorationLine: 'line-through', opacity: 0.7 } : undefined}
        >
          {item.title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Dot hex={p?.hex ?? UNASSIGNED_HEX} size={8} />
          <Text variant="small" muted>
            {p?.name ?? 'Sin asignar'}
            {showDate ? ` · ${longDate(item.due_date)}` : ''}
          </Text>
          <Text
            variant="small"
            color={statusTone(status, t)}
            style={{ fontFamily: t.fonts.bodySemibold }}
          >
            · {statusLabels[status]}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.done }}
        accessibilityLabel={
          item.done ? `Marcar ${item.title} como pendiente` : `Marcar ${item.title} como hecho`
        }
        onPress={onToggle}
        hitSlop={8}
        style={{ paddingHorizontal: 14, justifyContent: 'center' }}
      >
        <Ionicons
          name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
          size={28}
          color={item.done ? t.colors.success : t.colors.textMuted}
        />
      </Pressable>
    </Card>
  );
}
