import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { useDashboard } from '@/api/dashboard';
import { useAuth } from '@/providers/AuthProvider';

type IconName = keyof typeof Ionicons.glyphMap;

const tabs: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Inicio', icon: 'home-outline' },
  { name: 'works', title: 'Trabajos', icon: 'images-outline' },
  { name: 'calendar', title: 'Calendario', icon: 'calendar-outline' },
  { name: 'messages', title: 'Mensajes', icon: 'chatbubbles-outline' },
  { name: 'clients', title: 'Clientes', icon: 'people-outline' },
  { name: 'settings', title: 'Ajustes', icon: 'settings-outline' },
];

export default function TabsLayout() {
  const t = useTheme();
  const { business } = useAuth();
  const unread = useDashboard(business?.id ?? '').data?.unreadMessages ?? 0;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.colors.accentText,
        tabBarInactiveTintColor: t.colors.textMuted,
        tabBarStyle: { backgroundColor: t.colors.surface, borderTopColor: t.colors.border },
        tabBarLabelStyle: { fontFamily: t.fonts.bodyMedium, fontSize: 11 },
        sceneStyle: { backgroundColor: t.colors.background },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size }) => (
              <Ionicons name={tab.icon} color={color as string} size={size} />
            ),
            tabBarBadge: tab.name === 'messages' && unread > 0 ? unread : undefined,
            tabBarBadgeStyle: { backgroundColor: t.palette.pink, color: t.palette.ink },
          }}
        />
      ))}
    </Tabs>
  );
}
