import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Banner, Button, Chip, Grid, KV, Metric, NumberField, PlatformMark, PressableScale, Screen, Section, StatusDot, T, Toggle, useTheme, Icon } from '../design';
import { PLATFORMS } from '../domain/defaults';
import { relativeTime } from '../domain/format';
import { PLATFORM_IDS, PlatformId } from '../domain/types';
import { platformStatus, useIntegration } from '../hooks/integration';
import { Native } from '../native/RidePilotNative';
import { RootStackParamList } from '../navigation/types';
import { useSettings } from '../state/settingsStore';
import { useUi } from '../state/uiStore';
import { AutoAcceptControl } from './AutoAccept';
import { useSimulate } from './shared';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const dot = (s: string) => (s === 'listening' || s === 'waiting' ? 'ok' : s === 'degraded' ? 'error' : s === 'paused' || s === 'not_installed' ? 'off' : 'warn');

export function PlatformsScreen() {
  const nav = useNavigation<Nav>();
  const { c } = useTheme();
  const integ = useIntegration();
  const platforms = useSettings(s => s.platforms);
  const onDuty = useSettings(s => s.prefs.onDuty);
  const screen = useSettings(s => s.prefs.screenReading);
  return (
    <Screen back testID="screen-platforms" kicker="Integrations" title="Platforms" refreshing={integ.loading} onRefresh={integ.refresh}>
      {integ.error ? <Banner kind="error" title="Could not read integration status" body={integ.error} action={<Button label="Retry" small full={false} variant="ghost" onPress={integ.refresh} />} /> : null}
      <T v="small" color="muted" style={{ marginBottom: 12 }}>RidePilot reads each driver app on this phone only. No account login, no server.</T>
      {PLATFORM_IDS.map(id => {
        const st = platformStatus(id, platforms[id].enabled && onDuty, integ, screen);
        return (
          <PressableScale key={id} testID={`platform-${id}`} accessibilityRole="button" accessibilityLabel={`${PLATFORMS[id].name}, ${st.label}`} onPress={() => nav.navigate('PlatformDetail', { id })} scaleTo={0.99}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <PlatformMark id={id} size={40} />
              <View style={{ flex: 1, gap: 4 }}>
                <T v="h3">{PLATFORMS[id].name}</T>
                <StatusDot state={dot(st.status)} label={st.label} />
                <T v="small" color="muted">{st.detail}</T>
              </View>
              <Icon name="chevR" size={18} color={c.dim} />
            </View>
          </PressableScale>
        );
      })}
      <View style={{ marginTop: 24 }}>
        <Button testID="platforms-permissions" label="Permissions & setup" icon="shield" variant="secondary" onPress={() => nav.navigate('Permissions')} />
      </View>
    </Screen>
  );
}

export function PlatformDetailScreen() {
  const nav = useNavigation<Nav>();
  const { id } = useRoute<RouteProp<RootStackParamList, 'PlatformDetail'>>().params as { id: PlatformId };
  const meta = PLATFORMS[id];
  const integ = useIntegration();
  const conn = useSettings(s => s.platforms[id]);
  const setPlatform = useSettings(s => s.setPlatform);
  const onDuty = useSettings(s => s.prefs.onDuty);
  const screen = useSettings(s => s.prefs.screenReading);
  const toast = useUi(s => s.toast);
  const sim = useSimulate();
  const [commission, setCommission] = useState<number | null>(conn.commissionPct);
  const st = platformStatus(id, conn.enabled && onDuty, integ, screen);
  const h = integ.health?.platforms[id];
  const info = integ.platforms.find(p => p.id === id);

  return (
    <Screen back testID={`screen-platform-${id}`} kicker="Platform" title={meta.name} right={<PlatformMark id={id} size={32} />} refreshing={integ.loading} onRefresh={integ.refresh}>
      <StatusDot state={dot(st.status)} label={st.label} />
      <T v="small" color="muted" style={{ marginTop: 6 }}>{st.detail}</T>

      <Section index="01" title="Connection">
        <Toggle testID={`platform-enabled-${id}`} label={`Watch ${meta.name}`} sub={onDuty ? 'Offers from this app are scored' : 'You are off duty: all platforms paused'} value={conn.enabled} onChange={v => setPlatform(id, { enabled: v })} />
        <KV k="Driver app" v={meta.appName} />
        <KV k="Installed" v={info ? (info.installed ? `Yes${info.versionName ? ` · v${info.versionName}` : ''}` : 'Not found') : 'Unknown'} />
        <KV k="Package" v={meta.packages[0]} />
        <KV k="Integration" v={meta.integration} />
        <View style={{ marginTop: 12, gap: 8 }}>
          <Button testID={`platform-open-${id}`} label={`Open ${meta.name}`} icon="external" variant="secondary" disabled={info ? !info.launchable : false} onPress={async () => { const r = await Native.launchPlatformApp(id); if (!r.ok) toast('error', `Could not open ${meta.appName}. Is it installed?`); }} />
        </View>
      </Section>

      <Section index="02" title="Detection">
        <Grid>
          <Metric label="Offers read" value={String(h?.offersParsed ?? 0)} />
          <Metric label="Last offer" value={h && h.lastOfferAt > 0 ? relativeTime(h.lastOfferAt) : 'None yet'} />
          <Metric label="Notifications" value={String(h?.notificationsSeen ?? 0)} />
          <Metric label="Screens" value={String(h?.screensSeen ?? 0)} />
        </Grid>
        {h?.lastIgnoreReason ? <T v="small" color="muted" style={{ marginTop: 12 }}>Last ignored: {h.lastIgnoreReason}</T> : null}
        {h && h.lastOffer ? <T v="small" color="muted" style={{ marginTop: 6 }}>Last offer: {h.lastOffer.fare !== null && h.lastOffer.fare !== undefined ? `₹${h.lastOffer.fare}` : 'fare unknown'}{h.lastOffer.nativeVerdict ? ` · ${h.lastOffer.nativeVerdict}` : ''}</T> : null}
        <View style={{ marginTop: 12, gap: 8 }}>
          <Button testID={`platform-simulate-${id}`} label="Send a simulated offer" icon="flask" variant="ghost" loading={sim.busy} onPress={() => sim.run(id)} />
          <T v="caption" color="dim">Simulated offers are clearly labelled and exercise the real parser, rules and alert pipeline without needing a live ride.</T>
        </View>
      </Section>

      <Section index="03" title="Auto-accept">
        <AutoAcceptControl id={id} />
      </Section>

      <Section index="04" title="Deduction estimate">
        <T v="small" color="muted" style={{ marginBottom: 12 }}>{meta.name} does not tell RidePilot what it deducts. Enter your usual commission to estimate net earnings. It is shown as an estimate, never as an actual charge.</T>
        <NumberField testID={`platform-commission-${id}`} label="Typical commission" suffix="%" allowEmpty max={60} value={commission} onChange={v => { setCommission(v); setPlatform(id, { commissionPct: v }); }} hint="Leave empty if unknown" />
      </Section>

      <Section index="05" title="What works">
        {meta.features.map(f => <View key={f} style={{ flexDirection: 'row', gap: 10, paddingVertical: 6 }}><Icon name="check" size={16} color="#C6F432" /><View style={{ flex: 1 }}><T v="small">{f}</T></View></View>)}
        <T v="label" color="muted" style={{ marginTop: 16, marginBottom: 4 }}>Limits</T>
        {meta.limits.map(f => <View key={f} style={{ flexDirection: 'row', gap: 10, paddingVertical: 6 }}><Icon name="info" size={16} color="#8A8A92" /><View style={{ flex: 1 }}><T v="small" color="muted">{f}</T></View></View>)}
        <Banner kind="info" title="Verify on your phone" body="Detection was built from public information about these apps and tested with synthetic offers. Use the simulator and Detection Lab to confirm it works with your app version." />
      </Section>

      <Section index="06" title="Troubleshooting">
        <View style={{ gap: 8 }}>
          <Button testID={`platform-fix-access-${id}`} label="Notification access" variant="secondary" onPress={() => Native.openSettings('notificationListener')} />
          <Button testID={`platform-fix-app-${id}`} label={`${meta.appName} notification settings`} variant="secondary" onPress={() => Native.openSettings(`platform:${id}`)} />
          <Button testID={`platform-fix-battery-${id}`} label="Battery & background help" variant="secondary" onPress={() => nav.navigate('Permissions')} />
          <Button testID={`platform-lab-${id}`} label="Open Detection Lab" variant="ghost" onPress={() => nav.navigate('DetectionLab')} />
        </View>
        <View style={{ marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Go online in the driver app" />
          <Chip label="Allow its notifications" />
        </View>
      </Section>
    </Screen>
  );
}
