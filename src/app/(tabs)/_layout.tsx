import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';

import { FloatingTabBar } from '@/components/FloatingTabBar';
import { useRequestCount, useUnreadChats } from '@/features/social/hooks';
import { currentUid } from '@/lib/firebase';
import { startPurchases } from '@/lib/purchases';
import { listenForOpens, syncPush } from '@/lib/push';
import { useTheme } from '@/theme';

const badge = (n: number) => (n > 0 ? (n > 9 ? '9+' : n) : undefined);

export default function TabsLayout() {
  const { colors } = useTheme();
  const requests = useRequestCount();
  const unread = useUnreadChats();

  // Signed in from here on: keep the push token fresh and open tapped notifications.
  useEffect(() => {
    const uid = currentUid();
    if (uid) startPurchases(uid);
    const stopSync = syncPush();
    const stopOpens = listenForOpens((route) => router.push(route as never));
    return () => {
      stopSync();
      stopOpens();
    };
  }, []);

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        // Cross-fade between tabs (motion plan: quick and light).
        animation: 'fade',
        sceneStyle: { backgroundColor: colors.background },
      }}>
      <Tabs.Screen name="discover" options={{ title: 'Discover' }} />
      <Tabs.Screen name="requests" options={{ title: 'Requests', tabBarBadge: badge(requests) }} />
      <Tabs.Screen name="chats" options={{ title: 'Chats', tabBarBadge: badge(unread) }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
