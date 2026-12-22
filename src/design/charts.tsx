import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { formatNumber } from '../domain/format';
import { T } from './primitives';
import { useTheme } from './theme';
import { font } from './tokens';

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/* ------------------------------ AnimatedNumber ------------------------------ */
/** Counts up to `value`. Pure JS timer: robust, cheap (one small Text). */
export function useCountUp(value: number, duration = 700, disabled = false): number {
  const [shown, setShown] = useState(disabled ? value : 0);
  const from = useRef(0);
  useEffect(() => {
    if (disabled) {
      setShown(value);
      return undefined;
    }
    const start = Date.now();
    const a = from.current;
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const e = 1 - Math.pow(1 - t, 3);
      setShown(a + (value - a) * e);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, disabled]);
  return shown;
}

export function AnimatedNumber({ value, prefix = '₹', decimals = 0, variant = 'display', suffix }: { value: number; prefix?: string; decimals?: number; variant?: 'display' | 'title' | 'num' | 'numSm'; suffix?: string }) {
  const { reduceMotion } = useTheme();
  const v = useCountUp(value, 700, reduceMotion);
  return (
    <T v={variant} testID="animated-number" accessibilityRole="text">
      {prefix}
      {formatNumber(v, decimals)}
      {suffix}
    </T>
  );
}

/* ------------------------------ BarChart ------------------------------ */
export interface Bar {
  label: string;
  value: number;
  secondary?: number;
  highlight?: boolean;
}

function AnimatedBar({ x, w, h, base, color, delay }: { x: number; w: number; h: number; base: number; color: string; delay: number }) {
  const { reduceMotion } = useTheme();
  const p = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    p.value = reduceMotion ? 1 : withDelay(delay, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
  }, [h, delay, reduceMotion, p]);
  const props = useAnimatedProps(() => ({ y: base - h * p.value, height: Math.max(0, h * p.value) }));
  return <AnimatedRect x={x} width={w} fill={color} animatedProps={props} />;
}

export function BarChart({ data, height = 160, unit = '₹', testID }: { data: Bar[]; height?: number; unit?: string; testID?: string }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const max = Math.max(1, ...data.map(d => d.value));
  const padB = 22;
  const padT = 16;
  const plotH = height - padB - padT;
  const slot = w > 0 && data.length ? w / data.length : 0;
  const bw = Math.min(28, slot * 0.56);
  return (
    <View testID={testID} onLayout={e => setW(e.nativeEvent.layout.width)} accessibilityLabel={`Bar chart. ${data.map(d => `${d.label} ${unit}${Math.round(d.value)}`).join(', ')}`}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          <Line x1={0} x2={w} y1={height - padB} y2={height - padB} stroke={c.lineStrong} strokeWidth={1} />
          <Line x1={0} x2={w} y1={padT} y2={padT} stroke={c.line} strokeWidth={1} strokeDasharray="2 4" />
          <SvgText x={0} y={padT - 4} fill={c.dim} fontSize={10} fontFamily={font.medium}>{`${unit}${formatNumber(max)}`}</SvgText>
          {data.map((d, i) => {
            const h = (d.value / max) * plotH;
            const x = i * slot + (slot - bw) / 2;
            return (
              <G key={d.label + i}>
                <AnimatedBar x={x} w={bw} h={h} base={height - padB} color={d.highlight ? c.accent : c.lineStrong} delay={i * 40} />
                <SvgText x={i * slot + slot / 2} y={height - 6} fill={d.highlight ? c.text : c.dim} fontSize={11} fontFamily={font.semibold} textAnchor="middle">{d.label}</SvgText>
              </G>
            );
          })}
        </Svg>
      ) : (
        <View style={{ height }} />
      )}
    </View>
  );
}

/* ------------------------------ LineChart ------------------------------ */
export function LineChart({ points, height = 120, testID }: { points: number[]; height?: number; testID?: string }) {
  const { c, reduceMotion } = useTheme();
  const [w, setW] = useState(0);
  const p = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    p.value = reduceMotion ? 1 : withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [points.length, reduceMotion, p]);
  const pad = 8;
  const max = Math.max(1, ...points);
  const min = Math.min(0, ...points);
  const xs = (i: number) => pad + (points.length <= 1 ? 0 : (i / (points.length - 1)) * (w - pad * 2));
  const ys = (v: number) => height - pad - ((v - min) / (max - min || 1)) * (height - pad * 2);
  const d = points.map((v, i) => `${i === 0 ? 'M' : 'L'}${xs(i).toFixed(1)} ${ys(v).toFixed(1)}`).join(' ');
  const len = 4000;
  const props = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - p.value) }));
  const last = points.length ? { x: xs(points.length - 1), y: ys(points[points.length - 1]) } : null;
  return (
    <View testID={testID} onLayout={e => setW(e.nativeEvent.layout.width)} accessibilityLabel={`Trend line over ${points.length} points`}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          <Line x1={0} x2={w} y1={height - pad} y2={height - pad} stroke={c.lineStrong} strokeWidth={1} />
          {points.length > 1 ? <AnimatedPath d={d} stroke={c.accent} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${len}`} animatedProps={props} /> : null}
          {last ? <AnimatedCircle cx={last.x} cy={last.y} r={4.5} fill={c.accent} /> : null}
        </Svg>
      ) : (
        <View style={{ height }} />
      )}
    </View>
  );
}

/* ------------------------------ StackBar ------------------------------ */
export function StackBar({ parts, height = 10 }: { parts: { key: string; value: number; color: string }[]; height?: number }) {
  const { c } = useTheme();
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <View style={{ flexDirection: 'row', height, backgroundColor: c.surface2, gap: 2 }} accessibilityRole="image">
      {total > 0 ? parts.filter(p => p.value > 0).map(p => <View key={p.key} style={{ flex: p.value / total, backgroundColor: p.color }} />) : null}
    </View>
  );
}

/* ------------------------------ Ring ------------------------------ */
export function Ring({ value, size = 96, stroke = 8, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const { c, reduceMotion } = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(reduceMotion ? value : 0);
  useEffect(() => {
    p.value = reduceMotion ? value : withTiming(Math.max(0, Math.min(1, value)), { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [value, reduceMotion, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surface2} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={c.accent} strokeWidth={stroke} fill="none" strokeDasharray={`${circ}`} strokeLinecap="butt" rotation={-90} origin={`${size / 2}, ${size / 2}`} animatedProps={props} />
      </Svg>
      {children}
    </View>
  );
}
