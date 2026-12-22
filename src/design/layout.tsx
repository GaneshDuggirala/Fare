import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StatusBar, StyleProp, View, ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useUi } from '../state/uiStore';
import { Icon } from './Icon';
import { Button, haptic, IconButton, T } from './primitives';
import { useTheme } from './theme';
import { elevation, MARGIN, radius, space } from './tokens';

/* ------------------------------ Screen ------------------------------ */
export function Screen({ children, title, kicker, back, right, scroll = true, refreshing, onRefresh, pad = true, footer, testID, tabScreen }: {
  children: React.ReactNode;
  title?: string;
  kicker?: string;
  back?: boolean;
  right?: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  pad?: boolean;
  footer?: React.ReactNode;
  testID?: string;
  tabScreen?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const body = (
    <View style={{ paddingHorizontal: pad ? MARGIN : 0, paddingBottom: space[8] + (tabScreen ? 84 : 0) }}>{children}</View>
  );
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <StatusBar barStyle={c.mode === 'dark' ? 'light-content' : 'dark-content'} />
      {(title || back || right) && (
        <View style={{ paddingHorizontal: MARGIN, paddingTop: space[2], paddingBottom: space[3] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginLeft: back ? -12 : 0 }}>
            {back ? <IconButton testID="header-back" icon="chevL" label="Go back" onPress={() => nav.goBack()} /> : <View />}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>{right}</View>
          </View>
          {kicker ? <T v="label" color="accent" style={{ marginTop: space[2] }}>{kicker}</T> : null}
          {title ? <T v="h1" accessibilityRole="header" style={{ marginTop: kicker ? 4 : space[2] }}>{title}</T> : null}
        </View>
      )}
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} /> : undefined}>
          {body}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingHorizontal: pad ? MARGIN : 0 }}>{children}</View>
      )}
      {footer ? <View style={{ paddingHorizontal: MARGIN, paddingTop: space[3], paddingBottom: Math.max(insets.bottom, space[4]), borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.bg }}>{footer}</View> : null}
    </View>
  );
}

/* ------------------------------ Bottom sheet ------------------------------ */
export function BottomSheet({ visible, onClose, title, children, testID }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode; testID?: string }) {
  const { c, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(180)} exiting={reduceMotion ? undefined : FadeOut.duration(140)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.scrim }}>
          <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Animated.View
            testID={testID}
            entering={reduceMotion ? undefined : SlideInDown.duration(280).easing(Easing.out(Easing.cubic))}
            exiting={reduceMotion ? undefined : SlideOutDown.duration(200)}
            style={[{ backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.lineStrong, maxHeight: '88%', paddingBottom: Math.max(insets.bottom, space[4]) }, elevation.sheet]}>
            <View style={{ alignItems: 'center', paddingTop: 10 }}>
              <View style={{ width: 36, height: 4, backgroundColor: c.lineStrong, borderRadius: 2 }} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: MARGIN, paddingRight: 8, paddingTop: 6 }}>
              <T v="h3" accessibilityRole="header">{title}</T>
              <IconButton icon="close" label="Close sheet" onPress={onClose} />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: MARGIN, paddingBottom: space[4] }}>
              {children}
            </ScrollView>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/* ------------------------------ Confirm dialog ------------------------------ */
export function ConfirmDialog({ visible, title, body, confirmLabel = 'Confirm', danger, onConfirm, onCancel }: { visible: boolean; title: string; body: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const { c, reduceMotion } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(160)} style={{ flex: 1, backgroundColor: c.scrim, justifyContent: 'center', padding: MARGIN }}>
        <View testID="confirm-dialog" style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.lineStrong, padding: space[5], gap: 12, borderRadius: radius.xs }}>
          <T v="h2" accessibilityRole="header">{title}</T>
          <T v="body" color="muted">{body}</T>
          <View style={{ gap: 8, marginTop: 8 }}>
            <Button testID="confirm-yes" label={confirmLabel} variant={danger ? 'danger' : 'primary'} onPress={onConfirm} />
            <Button testID="confirm-no" label="Cancel" variant="ghost" onPress={onCancel} />
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}

export function useConfirm() {
  const [state, setState] = useState<null | { title: string; body: string; confirmLabel?: string; danger?: boolean; run: () => void }>(null);
  const node = state ? (
    <ConfirmDialog
      visible
      title={state.title}
      body={state.body}
      confirmLabel={state.confirmLabel}
      danger={state.danger}
      onCancel={() => setState(null)}
      onConfirm={() => {
        const run = state.run;
        setState(null);
        run();
      }}
    />
  ) : null;
  return { ask: (cfg: { title: string; body: string; confirmLabel?: string; danger?: boolean }, run: () => void) => setState({ ...cfg, run }), node };
}

/* ------------------------------ Toasts ------------------------------ */
export function ToastHost() {
  const toasts = useUi(s => s.toasts);
  const dismiss = useUi(s => s.dismiss);
  const insets = useSafeAreaInsets();
  const { c, reduceMotion } = useTheme();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: MARGIN, right: MARGIN, bottom: insets.bottom + 92, gap: 8 }}>
      {toasts.map(t => (
        <Animated.View key={t.id} entering={reduceMotion ? undefined : SlideInDown.duration(220)} exiting={reduceMotion ? undefined : FadeOut.duration(160)}>
          <Pressable
            accessibilityRole="alert"
            onPress={() => dismiss(t.id)}
            style={{ backgroundColor: c.text, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', gap: 10, alignItems: 'center', borderLeftWidth: 4, borderLeftColor: t.kind === 'error' ? c.error : t.kind === 'success' ? c.success : c.accent }}>
            <Icon name={t.kind === 'error' ? 'warn' : t.kind === 'success' ? 'check' : 'info'} size={18} color={c.bg} />
            <T v="bodyStrong" style={{ color: c.bg, flex: 1 }}>{t.text}</T>
          </Pressable>
        </Animated.View>
      ))}
    </View>
  );
}

/** Android hardware back inside a modal-like state (e.g. onboarding steps). */
export function useBackHandler(handler: () => boolean, enabled = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!enabled) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => ref.current());
    return () => sub.remove();
  }, [enabled]);
}

export function Spacer({ h = space[4] }: { h?: number }) {
  return <View style={{ height: h }} />;
}

export function Grid({ cols = 2, gap = 12, children, style }: { cols?: number; gap?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const items = React.Children.toArray(children);
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return (
    <View style={[{ gap }, style]}>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', gap }}>
          {Array.from({ length: cols }).map((_, k) => (
            <View key={k} style={{ flex: 1 }}>{r[k] ?? null}</View>
          ))}
        </View>
      ))}
    </View>
  );
}

export { haptic };
export const useFadeIn = () => {
  const o = useSharedValue(0);
  useEffect(() => {
    o.value = withTiming(1, { duration: 300 });
  }, [o]);
  return useAnimatedStyle(() => ({ opacity: o.value }));
};
