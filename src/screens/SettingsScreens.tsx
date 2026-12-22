import React from 'react';
import { View } from 'react-native';
import { Banner, Chip, Field, NumberField, Screen, Section, Segmented, T, Toggle } from '../design';
import { useSettings } from '../state/settingsStore';

export function ProfileEditScreen() {
  const d = useSettings(s => s.driver);
  const set = useSettings(s => s.setDriver);
  return (
    <Screen back testID="screen-profile-edit" kicker="You" title="Driver profile">
      <Field testID="pf-name" label="Name" value={d.name} onChangeText={t => set({ name: t })} maxLength={40} />
      <Field testID="pf-city" label="City" value={d.city} onChangeText={t => set({ city: t })} maxLength={40} />
      <NumberField testID="pf-daily" label="Daily target (net)" prefix="₹" min={0} value={d.dailyTarget} onChange={v => v !== null && set({ dailyTarget: v })} />
      <NumberField testID="pf-weekly" label="Weekly target (optional)" prefix="₹" allowEmpty value={d.weeklyTarget} onChange={v => set({ weeklyTarget: v })} hint="Empty = 7 × daily target" />
      <Banner kind="info" title="Stays on this phone" body="Your name and city are used only to greet you. They are never sent anywhere." />
    </Screen>
  );
}

export function AppSettingsScreen() {
  const p = useSettings(s => s.prefs);
  const set = useSettings(s => s.setPrefs);
  return (
    <Screen back testID="screen-app-settings" kicker="Preferences" title="App settings">
      <Section index="01" title="Duty">
        <Toggle testID="set-duty" label="On duty" sub="Off pauses detection and alerts for every platform" value={p.onDuty} onChange={v => set({ onDuty: v })} />
      </Section>
      <Section index="02" title="Appearance">
        <Segmented testID="set-theme" value={p.theme} onChange={v => set({ theme: v })} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'System' }]} />
        <View style={{ marginTop: 8 }}>
          <Toggle testID="set-haptics" label="Haptic feedback" value={p.haptics} onChange={v => set({ haptics: v })} />
          <Toggle testID="set-motion" label="Reduce motion" sub="Fewer animations" value={p.reduceMotion} onChange={v => set({ reduceMotion: v })} />
        </View>
      </Section>
      <Section index="03" title="Analytics">
        <T v="label" color="muted" style={{ marginBottom: 6 }}>Week starts on</T>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
          <Chip testID="set-week-1" label="Monday" selected={p.weekStartsOn === 1} onPress={() => set({ weekStartsOn: 1 })} />
          <Chip testID="set-week-0" label="Sunday" selected={p.weekStartsOn === 0} onPress={() => set({ weekStartsOn: 0 })} />
        </View>
        <T v="label" color="muted" style={{ marginBottom: 6 }}>Vehicle costs in Earnings</T>
        <Segmented testID="set-expense" value={p.expenseMode} onChange={v => set({ expenseMode: v })} options={[{ value: 'estimated', label: 'Estimated' }, { value: 'logged', label: 'Logged expenses' }]} />
        <T v="caption" color="dim" style={{ marginTop: 8 }}>Estimated uses your mileage, fuel price and maintenance. Logged uses expenses you add by hand.</T>
      </Section>
    </Screen>
  );
}
