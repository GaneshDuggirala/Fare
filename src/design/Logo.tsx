import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { T } from './primitives';
import { useTheme } from './theme';

/** RidePilot mark: a navigation arrowhead over a baseline rule. Same geometry as the launcher icon. */
export function LogoMark({ size = 48, color }: { size?: number; color?: string }) {
  const { c } = useTheme();
  const fill = color ?? c.accent;
  return (
    <Svg width={size} height={size} viewBox="24 16 60 76" accessibilityLabel="RidePilot logo">
      <Path d="M54 25 L75 70 L54 60 L33 70 Z" fill={fill} />
      <Path d="M33 78 L75 78 L75 82 L33 82 Z" fill={fill} />
    </Svg>
  );
}

export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <LogoMark size={size * 1.4} />
      <T v="h2">RidePilot</T>
    </View>
  );
}
