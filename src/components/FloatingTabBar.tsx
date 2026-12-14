import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { fonts, gutter, minTouch, useTheme } from '@/theme';

const ICONS: Record<string, IconName> = {
  discover: 'discover',
  requests: 'requests',
  chats: 'chats',
  profile: 'profile',
};

/** Petroleum Ink bar that floats 16 above the bottom edge. Active tab in copper. */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { colors } = useTheme();

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 16) }]}>
      <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: colors.tabBar }]}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const badge = options.tabBarBadge;
          const color = focused ? colors.tabActive : colors.tabInactive;

          return (
            <PressableScale
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={badge ? `${label}, ${badge} new` : label}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={styles.tab}>
              <View>
                <Icon name={ICONS[route.name] ?? 'other'} size={22} color={color} />
                {badge ? (
                  <View style={[styles.badge, { backgroundColor: colors.accent }]}>
                    <Text style={[styles.badgeText, { color: colors.sheet }]}>{badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.label, { color }]}>{label}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: gutter, right: gutter },
  bar: {
    flexDirection: 'row',
    borderRadius: 24,
    paddingVertical: 8,
    paddingHorizontal: 6,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  tab: { flex: 1, minHeight: minTouch, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontFamily: fonts.overline, fontSize: 11 },
  badge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.overline, fontSize: 11 },
});

/** Space to leave at the bottom of tab screens so content clears the floating bar. */
export const TAB_BAR_SPACE = 104;
