import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  PressableProps,
  StyleProp,
  Text as RNText,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Native } from '../native/RidePilotNative';
import { Icon, IconName } from './Icon';
import { useStyles, useTheme } from './theme';
import { font, HIT, radius, space, TextVariant, type } from './tokens';

/* ------------------------------ Text ------------------------------ */
interface TProps {
  v?: TextVariant;
  color?: 'text' | 'muted' | 'dim' | 'accent' | 'success' | 'warn' | 'error' | 'ink';
  children?: React.ReactNode;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  align?: 'left' | 'center' | 'right';
  tabular?: boolean;
  accessibilityRole?: 'header' | 'text';
  testID?: string;
}
export function T({ v = 'body', color = 'text', children, style, numberOfLines, align, tabular, accessibilityRole, testID }: TProps) {
  const { c } = useTheme();
  const col = color === 'accent' ? c.accentText : color === 'ink' ? c.accentInk : c[color];
  const base = type[v];
  return (
    <RNText
      testID={testID}
      accessibilityRole={accessibilityRole}
      numberOfLines={numberOfLines}
      allowFontScaling
      maxFontSizeMultiplier={1.25}
      style={[base, { color: col, textAlign: align }, (tabular || v === 'num' || v === 'display' || v === 'title' || v === 'numSm') && { fontVariant: ['tabular-nums'] }, style]}>
      {children}
    </RNText>
  );
}

/* ------------------------------ Press ------------------------------ */
export function haptic(kind: 'tick' | 'select' | 'success' | 'error' = 'tick') {
  Native.haptic(kind);
}

export function PressableScale({ children, style, onPress, haptics = true, scaleTo = 0.97, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; haptics?: boolean; scaleTo?: number }) {
  const { reduceMotion, haptics: hOn } = useTheme();
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      {...rest}
      onPressIn={() => {
        if (!reduceMotion) s.value = withTiming(scaleTo, { duration: 90 });
      }}
      onPressOut={() => {
        if (!reduceMotion) s.value = withSpring(1, { damping: 14, stiffness: 260 });
      }}
      onPress={e => {
        if (haptics && hOn) haptic('tick');
        onPress?.(e);
      }}>
      <Animated.View style={[a, style]}>{children as React.ReactNode}</Animated.View>
    </Pressable>
  );
}

/* ------------------------------ Button ------------------------------ */
export function Button({ label, onPress, variant = 'primary', icon, loading, disabled, small, full = true, testID }: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  full?: boolean;
  testID?: string;
}) {
  const { c } = useTheme();
  const bg = variant === 'primary' ? c.accent : variant === 'danger' ? 'transparent' : variant === 'secondary' ? c.surface2 : 'transparent';
  const fg = variant === 'primary' ? c.accentInk : variant === 'danger' ? c.error : c.text;
  const border = variant === 'danger' ? c.error : variant === 'ghost' ? c.lineStrong : 'transparent';
  const off = disabled || loading;
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={{
        height: small ? 40 : HIT + 4,
        paddingHorizontal: small ? 14 : 20,
        borderRadius: radius.xs,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: border,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        opacity: off ? 0.45 : 1,
        alignSelf: full ? 'stretch' : 'flex-start',
      }}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <RNText style={{ fontFamily: font.semibold, fontSize: small ? 13 : 15, color: fg, letterSpacing: 0.1 }}>{label}</RNText>
    </PressableScale>
  );
}

export function IconButton({ icon, onPress, label, size = 22, testID }: { icon: IconName; onPress: () => void; label: string; size?: number; testID?: string }) {
  const { c } = useTheme();
  return (
    <PressableScale testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size} color={c.text} />
    </PressableScale>
  );
}

/* ------------------------------ Layout atoms ------------------------------ */
export function Rule({ strong, style }: { strong?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ height: 1, backgroundColor: strong ? c.lineStrong : c.line }, style]} />;
}

export function Card({ children, style, accent }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; accent?: string }) {
  const s = useStyles(c => ({ card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.sm, padding: space[4] } }));
  return <View style={[s.card, accent ? { borderLeftWidth: 3, borderLeftColor: accent } : null, style]}>{children}</View>;
}

/** Editorial section head: "01 — Today" with a hairline rule above. */
export function Section({ index, title, action, children, style }: { index?: string; title: string; action?: React.ReactNode; children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[{ marginTop: space[8] }, style]}>
      <Rule strong />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space[3], paddingBottom: space[4] }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'baseline' }}>
          {index ? <T v="label" color="accent">{index}</T> : null}
          <T v="label" color="muted" accessibilityRole="header">{title}</T>
        </View>
        {action}
      </View>
      {children}
      <View style={{ height: 0, backgroundColor: c.bg }} />
    </View>
  );
}

export function Row({ label, value, sub, onPress, icon, right, testID, danger, last }: {
  label: string;
  value?: string;
  sub?: string;
  onPress?: () => void;
  icon?: IconName;
  right?: React.ReactNode;
  testID?: string;
  danger?: boolean;
  last?: boolean;
}) {
  const { c } = useTheme();
  const body = (
    <View style={{ minHeight: 56, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line }}>
      {icon ? <Icon name={icon} size={20} color={danger ? c.error : c.muted} /> : null}
      <View style={{ flex: 1 }}>
        <T v="bodyStrong" color={danger ? 'error' : 'text'}>{label}</T>
        {sub ? <T v="small" color="muted">{sub}</T> : null}
      </View>
      {value ? <T v="body" color="muted" numberOfLines={1} style={{ maxWidth: '45%' }}>{value}</T> : null}
      {right}
      {onPress && !right ? <Icon name="chevR" size={18} color={c.dim} /> : null}
    </View>
  );
  return onPress ? (
    <PressableScale testID={testID} accessibilityRole="button" accessibilityLabel={`${label}${value ? `, ${value}` : ''}`} onPress={onPress} scaleTo={0.99}>
      {body}
    </PressableScale>
  ) : (
    body
  );
}

export function Chip({ label, selected, onPress, icon, testID }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName; testID?: string }) {
  const { c } = useTheme();
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        height: 36,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: selected ? c.accent : c.lineStrong,
        backgroundColor: selected ? c.accent : 'transparent',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      }}>
      {icon ? <Icon name={icon} size={15} color={selected ? c.accentInk : c.muted} /> : null}
      <RNText style={{ fontFamily: font.semibold, fontSize: 13, color: selected ? c.accentInk : c.text }}>{label}</RNText>
    </PressableScale>
  );
}

export function Segmented<V extends string>({ options, value, onChange, testID }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void; testID?: string }) {
  const { c, reduceMotion } = useTheme();
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex(o => o.value === value));
  const x = useSharedValue(0);
  useEffect(() => {
    const seg = w / options.length;
    x.value = reduceMotion ? idx * seg : withTiming(idx * seg, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [idx, w, options.length, reduceMotion, x]);
  const ind = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View testID={testID} onLayout={e => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', height: 44, borderWidth: 1, borderColor: c.lineStrong, borderRadius: radius.xs }}>
      {w > 0 ? <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: w / options.length, backgroundColor: c.text }, ind]} /> : null}
      {options.map(o => (
        <Pressable
          key={o.value}
          accessibilityRole="button"
          accessibilityState={{ selected: o.value === value }}
          accessibilityLabel={o.label}
          onPress={() => {
            haptic('select');
            onChange(o.value);
          }}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <RNText style={{ fontFamily: font.semibold, fontSize: 13, color: o.value === value ? c.bg : c.muted }}>{o.label}</RNText>
        </Pressable>
      ))}
    </View>
  );
}

export function Toggle({ value, onChange, label, sub, testID }: { value: boolean; onChange: (v: boolean) => void; label: string; sub?: string; testID?: string }) {
  const { c, reduceMotion } = useTheme();
  const p = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    p.value = reduceMotion ? (value ? 1 : 0) : withTiming(value ? 1 : 0, { duration: 180 });
  }, [value, reduceMotion, p]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(p.value, [0, 1], [c.surface2, c.accent]), borderColor: interpolateColor(p.value, [0, 1], [c.lineStrong, c.accent]) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: p.value * 20 }], backgroundColor: interpolateColor(p.value, [0, 1], [c.muted, c.accentInk]) }));
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => {
        haptic('select');
        onChange(!value);
      }}
      style={{ minHeight: 56, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ flex: 1 }}>
        <T v="bodyStrong">{label}</T>
        {sub ? <T v="small" color="muted">{sub}</T> : null}
      </View>
      <Animated.View style={[{ width: 48, height: 28, borderRadius: 14, borderWidth: 1, padding: 3 }, track]}>
        <Animated.View style={[{ width: 20, height: 20, borderRadius: 10 }, knob]} />
      </Animated.View>
    </Pressable>
  );
}

/* ------------------------------ Inputs ------------------------------ */
export function Field({ label, value, onChangeText, prefix, suffix, error, hint, keyboardType = 'default', placeholder, testID, multiline, maxLength, autoFocus, onSubmit }: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  prefix?: string;
  suffix?: string;
  error?: string | null;
  hint?: string;
  keyboardType?: TextInputProps['keyboardType'];
  placeholder?: string;
  testID?: string;
  multiline?: boolean;
  maxLength?: number;
  autoFocus?: boolean;
  onSubmit?: () => void;
}) {
  const { c } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ marginBottom: space[4] }}>
      <T v="label" color={error ? 'error' : focus ? 'accent' : 'muted'} style={{ marginBottom: 6 }}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', borderBottomWidth: 2, borderBottomColor: error ? c.error : focus ? c.accent : c.lineStrong, backgroundColor: c.surface, paddingHorizontal: 12, minHeight: 52 }}>
        {prefix ? <T v="bodyStrong" color="muted" style={{ marginRight: 6 }}>{prefix}</T> : null}
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          placeholder={placeholder}
          placeholderTextColor={c.dim}
          multiline={multiline}
          maxLength={maxLength}
          autoFocus={autoFocus}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onSubmitEditing={onSubmit}
          selectionColor={c.accent}
          style={{ flex: 1, color: c.text, fontFamily: font.medium, fontSize: 17, paddingVertical: 12, textAlignVertical: multiline ? 'top' : 'center', minHeight: multiline ? 80 : undefined }}
        />
        {suffix ? <T v="body" color="muted" style={{ marginLeft: 6 }}>{suffix}</T> : null}
      </View>
      {error ? <T v="small" color="error" style={{ marginTop: 4 }}>{error}</T> : hint ? <T v="small" color="muted" style={{ marginTop: 4 }}>{hint}</T> : null}
    </View>
  );
}

/** Number input that keeps the raw text while typing and reports a parsed number (or null when empty). */
export function NumberField({ label, value, onChange, prefix, suffix, hint, min = 0, max, decimals = true, allowEmpty, testID }: {
  label: string;
  value: number | null;
  onChange: (n: number | null) => void;
  prefix?: string;
  suffix?: string;
  hint?: string;
  min?: number;
  max?: number;
  decimals?: boolean;
  allowEmpty?: boolean;
  testID?: string;
}) {
  const [text, setText] = useState(value === null ? '' : String(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value === null ? '' : String(value));
    }
  }, [value]);
  const n = text.trim() === '' ? null : Number(text.replace(/,/g, ''));
  let error: string | null = null;
  if (n === null && !allowEmpty) error = 'Required';
  else if (n !== null && !Number.isFinite(n)) error = 'Enter a number';
  else if (n !== null && n < min) error = `Must be at least ${min}`;
  else if (n !== null && max !== undefined && n > max) error = `Must be at most ${max}`;
  return (
    <Field
      testID={testID}
      label={label}
      value={text}
      prefix={prefix}
      suffix={suffix}
      hint={hint}
      error={error}
      keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
      onChangeText={t => {
        const cleaned = t.replace(decimals ? /[^0-9.]/g : /[^0-9]/g, '');
        setText(cleaned);
        const parsed = cleaned === '' ? null : Number(cleaned);
        const ok = parsed === null ? !!allowEmpty : Number.isFinite(parsed) && parsed >= min && (max === undefined || parsed <= max);
        if (ok) {
          last.current = parsed;
          onChange(parsed);
        }
      }}
    />
  );
}

/* ------------------------------ Status ------------------------------ */
export function verdictColor(c: ReturnType<typeof useTheme>['c'], v: 'ACCEPTABLE' | 'REVIEW' | 'REJECT') {
  return v === 'ACCEPTABLE' ? c.success : v === 'REVIEW' ? c.warn : c.error;
}

export function VerdictPill({ verdict, big }: { verdict: 'ACCEPTABLE' | 'REVIEW' | 'REJECT'; big?: boolean }) {
  const { c } = useTheme();
  const col = verdictColor(c, verdict);
  const label = verdict === 'ACCEPTABLE' ? 'Acceptable' : verdict === 'REVIEW' ? 'Review' : 'Reject';
  return (
    <View accessibilityLabel={`Verdict: ${label}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', borderWidth: 1, borderColor: col, paddingHorizontal: big ? 12 : 8, height: big ? 34 : 24, borderRadius: radius.xs }}>
      <View style={{ width: big ? 10 : 8, height: big ? 10 : 8, backgroundColor: col, borderRadius: verdict === 'REVIEW' ? 0 : 5, transform: verdict === 'REVIEW' ? [{ rotate: '45deg' }] : [] }} />
      <RNText style={{ fontFamily: font.bold, fontSize: big ? 13 : 11, letterSpacing: 1.1, color: col, textTransform: 'uppercase' }}>{label}</RNText>
    </View>
  );
}

export function StatusDot({ state, label }: { state: 'ok' | 'warn' | 'off' | 'error'; label: string }) {
  const { c } = useTheme();
  const col = state === 'ok' ? c.success : state === 'warn' ? c.warn : state === 'error' ? c.error : c.dim;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityLabel={label}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col }} />
      <T v="caption" color="muted">{label}</T>
    </View>
  );
}

/** Geometric platform mark. We never ship third-party logos. */
export function PlatformMark({ id, size = 28 }: { id: 'rapido' | 'uber' | 'ola'; size?: number }) {
  const col = id === 'rapido' ? '#F6C026' : id === 'uber' ? '#F2F2EE' : '#9BD35A';
  const letter = id === 'rapido' ? 'R' : id === 'uber' ? 'U' : 'O';
  const shape: ViewStyle =
    id === 'rapido'
      ? { backgroundColor: col, borderRadius: 2 }
      : id === 'uber'
        ? { borderWidth: 2, borderColor: col, borderRadius: size / 2 }
        : { backgroundColor: col, borderTopLeftRadius: size / 2, borderBottomLeftRadius: size / 2, borderTopRightRadius: 2, borderBottomRightRadius: 2 };
  const ink = id === 'uber' ? col : '#0B0B0C';
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, shape]}>
      <RNText style={{ fontFamily: font.black, fontSize: size * 0.5, color: ink }}>{letter}</RNText>
    </View>
  );
}

/* ------------------------------ Progress ------------------------------ */
export function ProgressBar({ value, height = 6, color }: { value: number; height?: number; color?: string }) {
  const { c, reduceMotion } = useTheme();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = reduceMotion ? value : withTiming(Math.max(0, Math.min(1, value)), { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [value, reduceMotion, p]);
  const st = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }} style={{ height, backgroundColor: c.surface2, borderRadius: height / 2, overflow: 'hidden' }}>
      <Animated.View style={[{ height, backgroundColor: color ?? c.accent, borderRadius: height / 2 }, st]} />
    </View>
  );
}

/* ------------------------------ Skeleton / states ------------------------------ */
export function Skeleton({ h = 16, w = '100%', style }: { h?: number; w?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const { c, reduceMotion } = useTheme();
  const o = useSharedValue(0.4);
  useEffect(() => {
    if (!reduceMotion) o.value = withRepeat(withSequence(withTiming(0.9, { duration: 700 }), withTiming(0.4, { duration: 700 })), -1);
  }, [reduceMotion, o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View accessibilityElementsHidden style={[{ height: h, width: w, backgroundColor: c.surface2, borderRadius: radius.xs }, st, style]} />;
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <View style={{ gap: 14 }} testID="skeleton">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={{ gap: 8 }}>
          <Skeleton h={14} w="40%" />
          <Skeleton h={22} w="85%" />
        </View>
      ))}
    </View>
  );
}

export function EmptyState({ icon = 'dot', title, body, action }: { icon?: IconName; title: string; body: string; action?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: space[10], alignItems: 'flex-start', gap: 12 }}>
      <View style={{ width: 48, height: 48, borderWidth: 1, borderColor: c.lineStrong, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={22} color={c.muted} />
      </View>
      <T v="h2">{title}</T>
      <T v="body" color="muted">{body}</T>
      {action ? <View style={{ alignSelf: 'stretch', marginTop: 8 }}>{action}</View> : null}
    </View>
  );
}

export function ErrorState({ title = 'Something went wrong', body, onRetry }: { title?: string; body: string; onRetry?: () => void }) {
  return (
    <View style={{ paddingVertical: space[8], gap: 10 }} accessibilityRole="alert">
      <T v="h3" color="error">{title}</T>
      <T v="body" color="muted">{body}</T>
      {onRetry ? <Button label="Try again" variant="ghost" icon="refresh" onPress={onRetry} /> : null}
    </View>
  );
}

export function Banner({ kind, title, body, action }: { kind: 'info' | 'warn' | 'error' | 'success'; title: string; body?: string; action?: React.ReactNode }) {
  const { c } = useTheme();
  const col = kind === 'warn' ? c.warn : kind === 'error' ? c.error : kind === 'success' ? c.success : c.muted;
  return (
    <View accessibilityRole="alert" style={{ borderLeftWidth: 3, borderLeftColor: col, backgroundColor: c.surface, padding: space[4], gap: 6 }}>
      <T v="bodyStrong">{title}</T>
      {body ? <T v="small" color="muted">{body}</T> : null}
      {action}
    </View>
  );
}

export const enter = (i = 0, reduce = false) => (reduce ? undefined : FadeInDown.delay(Math.min(i, 8) * 45).duration(320).easing(Easing.out(Easing.cubic)));

export function Stagger({ i = 0, children, style }: { i?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { reduceMotion } = useTheme();
  return (
    <Animated.View entering={enter(i, reduceMotion)} style={style}>
      {children}
    </Animated.View>
  );
}
