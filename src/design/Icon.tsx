import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type Shape = ['p', string] | ['c', number, number, number] | ['r', number, number, number, number, number];

const I: Record<string, Shape[]> = {
  home: [['p', 'M4 11 12 4l8 7v9h-5v-6H9v6H4z']],
  offers: [['p', 'M13 3 5 14h6l-1 7 8-11h-6z']],
  earnings: [['p', 'M5 20v-6M12 20V5M19 20v-9']],
  history: [['c', 12, 12, 8], ['p', 'M12 8v4l3 2']],
  profile: [['c', 12, 8, 3.5], ['p', 'M5 20c0-4 3-6 7-6s7 2 7 6']],
  plus: [['p', 'M12 5v14M5 12h14']],
  minus: [['p', 'M5 12h14']],
  check: [['p', 'm5 12.5 4.5 4.5L19 7']],
  close: [['p', 'M6 6l12 12M18 6 6 18']],
  chevR: [['p', 'm9 5 7 7-7 7']],
  chevL: [['p', 'm15 5-7 7 7 7']],
  chevD: [['p', 'm5 9 7 7 7-7']],
  search: [['c', 11, 11, 6], ['p', 'm16 16 4 4']],
  filter: [['p', 'M4 6h16M7 12h10M10 18h4']],
  sliders: [['p', 'M4 8h9M17 8h3M4 16h3M11 16h9'], ['c', 15, 8, 2], ['c', 9, 16, 2]],
  bell: [['p', 'M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21h4']],
  shield: [['p', 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z']],
  pin: [['p', 'M12 21s6-5.5 6-11a6 6 0 0 0-12 0c0 5.5 6 11 6 11z'], ['c', 12, 10, 2]],
  route: [['c', 6, 18, 2], ['c', 18, 6, 2], ['p', 'M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6']],
  link: [['p', 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1']],
  download: [['p', 'M12 4v11m-5-5 5 5 5-5M5 20h14']],
  upload: [['p', 'M12 16V5m-5 5 5-5 5 5M5 20h14']],
  trash: [['p', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13']],
  edit: [['p', 'M4 20h4L19 9l-4-4L4 16z']],
  info: [['c', 12, 12, 9], ['p', 'M12 11v5M12 8h.01']],
  warn: [['p', 'M12 4 3 20h18zM12 10v4M12 17h.01']],
  refresh: [['p', 'M20 11a8 8 0 1 0-2 6M20 5v6h-6']],
  external: [['p', 'M14 4h6v6M20 4l-9 9M18 14v5H5V6h5']],
  play: [['p', 'M7 5v14l12-7z']],
  pause: [['p', 'M8 5v14M16 5v14']],
  target: [['c', 12, 12, 9], ['c', 12, 12, 5], ['c', 12, 12, 1]],
  wallet: [['p', 'M4 7h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 7l12-3v3M16 13h2']],
  rupee: [['p', 'M7 5h10M7 9h10M7 5c5 0 7 2 7 4s-2 4-7 4l7 6']],
  lock: [['r', 5, 11, 14, 9, 1], ['p', 'M8 11V8a4 4 0 0 1 8 0v3']],
  battery: [['r', 3, 8, 15, 8, 1], ['p', 'M21 11v2']],
  eye: [['p', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z'], ['c', 12, 12, 3]],
  help: [['c', 12, 12, 9], ['p', 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01']],
  power: [['p', 'M12 3v8M6.3 6.8a8 8 0 1 0 11.4 0']],
  bike: [['c', 6, 17, 3.5], ['c', 18, 17, 3.5], ['p', 'M6 17l4-8h5l3 8M9 9H7']],
  car: [['p', 'M5 16v-4l2-5h10l2 5v4M5 16h14M5 16v2M19 16v2'], ['c', 8, 14, 0.5], ['c', 16, 14, 0.5]],
  fuel: [['p', 'M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M5 20h9M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3M7 8h5']],
  wrench: [['p', 'M15 4a4 4 0 0 0-4 5.5L4.5 16a2 2 0 0 0 3 3l6.5-6.5A4 4 0 0 0 19.5 9l-3 3-3-1-1-3z']],
  calendar: [['r', 4, 5, 16, 15, 1], ['p', 'M4 10h16M9 3v4M15 3v4']],
  copy: [['r', 8, 8, 12, 12, 1], ['p', 'M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3']],
  file: [['p', 'M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6']],
  moon: [['p', 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z']],
  upRight: [['p', 'M7 17 17 7M8 7h9v9']],
  dot: [['c', 12, 12, 3]],
  bolt: [['p', 'M13 3 5 14h6l-1 7 8-11h-6z']],
  list: [['p', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01']],
  flask: [['p', 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8']],
};

export type IconName = keyof typeof I;

export function Icon({ name, size = 22, color = '#fff', stroke = 1.8, fill = false }: { name: IconName; size?: number; color?: string; stroke?: number; fill?: boolean }) {
  const shapes = I[name] ?? I.dot;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shapes.map((s, i) => {
        const common = { stroke: color, strokeWidth: stroke, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: fill ? color : 'none' };
        if (s[0] === 'p') {
          return <Path key={i} d={s[1]} {...common} />;
        }
        if (s[0] === 'c') {
          return <Circle key={i} cx={s[1]} cy={s[2]} r={s[3]} {...common} />;
        }
        return <Rect key={i} x={s[1]} y={s[2]} width={s[3]} height={s[4]} rx={s[5]} {...common} />;
      })}
    </Svg>
  );
}
