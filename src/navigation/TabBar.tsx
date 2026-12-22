import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic, Icon, IconName, T, useTheme } from '../design';

const ICONS: Record<string, IconName> = { Home: 'home', Offers: 'offers', Earnings: 'earnings', History: 'history', Profile: 'profile' };

export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { c, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const slot = w / state.routes.length;
  useEffect(() => {
    x.value = reduceMotion ? state.index * slot : withTiming(state.index * slot, { duration: 260, easing: Easing.out(Easing.cubic) });
  }, [state.index, slot, reduceMotion, x]);
  const ind = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line, paddingBottom: insets.bottom }}>
      {w > 0 ? <Animated.View style={[{ position: 'absolute', top: -1, height: 3, width: slot, alignItems: 'center' }, ind]}><View style={{ width: 28, height: 3, backgroundColor: c.accent }} /></Animated.View> : null}
      <View style={{ flexDirection: 'row' }}>
        {state.routes.map((r, i) => {
          const focused = state.index === i;
          return (
            <Pressable
              key={r.key}
              testID={`tab-${r.name}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={r.name}
              onPress={() => {
                const e = navigation.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
                if (!focused && !e.defaultPrevented) {
                  haptic('select');
                  navigation.navigate(r.name as never);
                }
              }}
              style={{ flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
              <Icon name={ICONS[r.name]} size={22} color={focused ? c.accent : c.dim} stroke={focused ? 2.2 : 1.8} />
              <T v="caption" style={{ color: focused ? c.text : c.dim, fontSize: 11 }}>{r.name}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
