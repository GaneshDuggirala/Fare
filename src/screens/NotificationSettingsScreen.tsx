import React from 'react';
import { View } from 'react-native';
import { Banner, Button, Chip, Screen, Section, T, Toggle } from '../design';
import { useIntegration } from '../hooks/integration';
import { Native } from '../native/RidePilotNative';
import { useSettings } from '../state/settingsStore';
import { useUi } from '../state/uiStore';
import { requestPostNotifications } from './PermissionsScreen';

const MUTES: { label: string; ms: number | null }[] = [
  { label: '30 min', ms: 30 * 60_000 },
  { label: '1 hour', ms: 60 * 60_000 },
  { label: '4 hours', ms: 4 * 60 * 60_000 },
  { label: 'Off', ms: null },
];

export function NotificationSettingsScreen() {
  const n = useSettings(s => s.notifications);
  const set = useSettings(s => s.setNotifications);
  const integ = useIntegration();
  const toast = useUi(s => s.toast);
  const muted = n.mutedUntil !== null && n.mutedUntil > Date.now();

  const test = async () => {
    if (!integ.permissions?.postNotifications) {
      const ok = await requestPostNotifications();
      await integ.refresh();
      if (!ok) { toast('error', 'Alerts are blocked. Allow them in Android settings.'); void Native.openSettings('appNotifications'); return; }
    }
    const r = await Native.postAlert('test', 'RidePilot test alert', 'Alerts are working. Offers worth taking will look like this.');
    toast(r.ok ? 'success' : 'error', r.ok ? 'Test alert sent' : r.error);
  };

  return (
    <Screen back testID="screen-notifications" kicker="Alerts" title="Notifications">
      {integ.permissions && !integ.permissions.postNotifications ? <Banner kind="warn" title="Alerts are blocked" body="Android is not letting RidePilot show alerts." action={<Button testID="notif-allow" label="Allow" small full={false} onPress={async () => { await requestPostNotifications(); await integ.refresh(); }} />} /> : null}
      <Section index="01" title="Offer alerts">
        <Toggle testID="notif-offers" label="Alert me about offers" sub="Master switch for offer alerts" value={n.offerAlerts} onChange={v => set({ offerAlerts: v })} />
        <Toggle testID="notif-qualifying" label="Offers worth taking" sub="Go and Review verdicts" value={n.qualifyingAlerts} onChange={v => set({ qualifyingAlerts: v })} />
        <Toggle testID="notif-below" label="Offers below my rules" sub="Skip verdicts, silent" value={n.belowThresholdAlerts} onChange={v => set({ belowThresholdAlerts: v })} />
      </Section>
      <Section index="02" title="Other">
        <Toggle testID="notif-target" label="Daily target reached" value={n.dailyTargetAlerts} onChange={v => set({ dailyTargetAlerts: v })} />
        <Toggle testID="notif-integration" label="Integration problems" sub="When detection stops working" value={n.integrationAlerts} onChange={v => set({ integrationAlerts: v })} />
      </Section>
      <Section index="03" title="Quiet mode">
        <T v="small" color="muted" style={{ marginBottom: 12 }}>{muted ? `Alerts are paused until ${new Date(n.mutedUntil as number).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Offers are still saved.` : 'Pause alerts for a while. Offers are still saved and scored.'}</T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {MUTES.map(m => <Chip key={m.label} testID={`mute-${m.label}`} label={m.label} selected={m.ms === null ? !muted : false} onPress={() => { set({ mutedUntil: m.ms === null ? null : Date.now() + m.ms }); toast('info', m.ms === null ? 'Alerts resumed' : `Alerts paused for ${m.label}`); }} />)}
        </View>
      </Section>
      <Section index="04" title="Check it works">
        <Button testID="notif-test" label="Send a test alert" icon="bell" variant="secondary" onPress={test} />
        <View style={{ marginTop: 8 }}><Button testID="notif-system" label="Android notification settings" variant="ghost" onPress={() => Native.openSettings('appNotifications')} /></View>
      </Section>
    </Screen>
  );
}
