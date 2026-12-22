import React, { useEffect, useState } from 'react';
import { PermissionsAndroid, Platform as RNPlatform, View } from 'react-native';
import { Banner, BottomSheet, Button, Screen, Section, StatusDot, T, Toggle } from '../design';
import { useIntegration } from '../hooks/integration';
import { Native } from '../native/RidePilotNative';
import { useSettings } from '../state/settingsStore';
import { useUi } from '../state/uiStore';

function Item({ title, body, ok, okLabel = 'On', action, testID }: { title: string; body: string; ok: boolean; okLabel?: string; action?: React.ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={{ paddingVertical: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T v="bodyStrong">{title}</T>
        <StatusDot state={ok ? 'ok' : 'warn'} label={ok ? okLabel : 'Needs setup'} />
      </View>
      <T v="small" color="muted">{body}</T>
      {action}
    </View>
  );
}

export async function requestPostNotifications(): Promise<boolean> {
  if (RNPlatform.OS !== 'android' || (RNPlatform.Version as number) < 33) return true;
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  return r === PermissionsAndroid.RESULTS.GRANTED;
}

export function PermissionsScreen() {
  const integ = useIntegration();
  const p = integ.permissions;
  const screen = useSettings(s => s.prefs.screenReading);
  const setPrefs = useSettings(s => s.setPrefs);
  const setConsent = useSettings(s => s.setConsent);
  const toast = useUi(s => s.toast);
  const [guide, setGuide] = useState<{ manufacturer: string; steps: string[] } | null>(null);
  const [sheet, setSheet] = useState(false);
  const [disclosure, setDisclosure] = useState(false);

  useEffect(() => {
    void Native.batteryGuidance().then(r => r.ok && setGuide(r.value));
  }, []);

  return (
    <Screen back testID="screen-permissions" kicker="Setup" title="Permissions" refreshing={integ.loading} onRefresh={integ.refresh}>
      {integ.error ? <Banner kind="error" title="Could not read permissions" body={integ.error} action={<Button label="Retry" small full={false} variant="ghost" onPress={integ.refresh} />} /> : null}
      <T v="small" color="muted">RidePilot works only on this phone. Nothing is uploaded and the release app has no internet permission.</T>

      <Section index="01" title="Notification access">
        <Item
          testID="perm-nls"
          title="Read driver-app notifications"
          ok={!!p?.notificationListener}
          body="Lets RidePilot see ride-request notifications from Rapido Captain, Uber Driver and Ola Driver only. Other apps' notifications are ignored and never stored."
          action={
            <View style={{ gap: 8 }}>
              <Button testID="perm-nls-open" label={p?.notificationListener ? 'Manage' : 'Turn on'} variant={p?.notificationListener ? 'secondary' : 'primary'} onPress={() => Native.openSettings('notificationListener')} />
              {p?.needsRestrictedSettingsStep && !p.notificationListener ? <Button testID="perm-restricted-help" label="Switch is greyed out?" variant="ghost" onPress={() => setSheet(true)} /> : null}
            </View>
          }
        />
      </Section>

      <Section index="02" title="Alerts">
        <Item
          testID="perm-post"
          title="Show RidePilot alerts"
          ok={!!p?.postNotifications}
          body="Needed to tell you when an offer is worth taking, with one tap to open the driver app."
          action={
            p?.postNotifications ? null : (
              <Button testID="perm-post-grant" label="Allow alerts" onPress={async () => { const ok = await requestPostNotifications(); if (!ok) { toast('info', 'Open app notification settings to allow alerts'); void Native.openSettings('appNotifications'); } await integ.refresh(); }} />
            )
          }
        />
      </Section>

      <Section index="03" title="Screen reading & auto-accept (optional)">
        <Item
          testID="perm-a11y"
          title="Read the offer card on screen"
          ok={screen && !!p?.accessibility}
          okLabel="On"
          body="Some offers never appear as notifications. With the Accessibility permission, RidePilot reads the visible offer in the three driver apps (nothing else) and, only if you switch on auto-accept for a platform, taps that app's Accept button for offers that pass all your rules. It never reads passwords or other apps."
          action={
            <View style={{ gap: 8 }}>
              <Toggle testID="perm-a11y-toggle" label="Screen reading" value={screen} onChange={v => (v ? setDisclosure(true) : setPrefs({ screenReading: false }))} />
              {screen && !p?.accessibility ? <Button testID="perm-a11y-open" label="Turn on RidePilot in Accessibility" onPress={() => Native.openSettings('accessibility')} /> : null}
              {screen && p?.accessibility ? <Button testID="perm-a11y-manage" label="Manage in Accessibility" variant="secondary" onPress={() => Native.openSettings('accessibility')} /> : null}
            </View>
          }
        />
      </Section>

      <Section index="04" title="Stay alive in the background">
        <Item
          testID="perm-battery"
          title="Battery unrestricted"
          ok={!!p?.batteryUnrestricted}
          body={`Phones from ${p?.manufacturer ?? 'some makers'} may stop background apps. Without this, offers can be missed when RidePilot is closed.`}
          action={
            <View style={{ gap: 8 }}>
              <Button testID="perm-battery-open" label="Battery settings" variant="secondary" onPress={() => Native.openSettings('battery')} />
              <Button testID="perm-autostart-open" label="Autostart / background apps" variant="ghost" onPress={() => Native.openSettings('autostart')} />
            </View>
          }
        />
        {guide ? (
          <View style={{ marginTop: 8 }}>
            <T v="label" color="muted" style={{ marginBottom: 6 }}>Steps for {guide.manufacturer}</T>
            {guide.steps.map((s, i) => <T key={i} v="small" color="muted" style={{ paddingVertical: 3 }}>{i + 1}. {s}</T>)}
          </View>
        ) : null}
      </Section>

      <Section index="05" title="App info">
        <Button testID="perm-app-details" label="Open Android app settings" variant="ghost" onPress={() => Native.openSettings('appDetails')} />
        {p ? <T v="caption" color="dim" style={{ marginTop: 8 }}>{p.manufacturer} {p.model} · Android API {p.sdk}</T> : null}
      </Section>

      <BottomSheet testID="restricted-sheet" visible={sheet} onClose={() => setSheet(false)} title="Allow restricted settings">
        <T v="small" color="muted" style={{ marginBottom: 12 }}>Android 13+ blocks Notification access and Accessibility for apps installed from a file (not Google Play) until you allow it once:</T>
        {['Open Android app settings for RidePilot (button below).', 'Tap the ⋮ menu in the top right.', 'Choose "Allow restricted settings" and confirm with your PIN or fingerprint.', 'Come back and turn on Notification access.'].map((s, i) => <T key={i} v="body" style={{ paddingVertical: 4 }}>{i + 1}. {s}</T>)}
        <View style={{ marginTop: 16, gap: 8 }}>
          <Button testID="restricted-open" label="Open app settings" onPress={() => Native.openSettings('appDetails')} />
          <Button label="Done" variant="ghost" onPress={() => setSheet(false)} />
        </View>
      </BottomSheet>

      <BottomSheet testID="a11y-disclosure" visible={disclosure} onClose={() => setDisclosure(false)} title="Before you turn this on">
        <T v="body" style={{ marginBottom: 8 }}>RidePilot uses Android's Accessibility service for one purpose: reading ride offers in Rapido Captain, Uber Driver and Ola Driver.</T>
        {['It sees text on those three apps only, chosen by Android itself.', 'It never reads passwords, messages or any other app.', 'Nothing is recorded, uploaded or shared. The release app has no internet access.', 'It can tap the driver app\'s Accept button only if you separately enable auto-accept per platform.', 'You can switch it off here or in Android settings at any time.'].map(s => <View key={s} style={{ flexDirection: 'row', gap: 8, paddingVertical: 4 }}><T v="body" color="accent">•</T><View style={{ flex: 1 }}><T v="small" color="muted">{s}</T></View></View>)}
        <View style={{ marginTop: 16, gap: 8 }}>
          <Button testID="a11y-agree" label="I agree, continue" onPress={() => { setPrefs({ screenReading: true }); setConsent(Date.now()); setDisclosure(false); void Native.openSettings('accessibility'); }} />
          <Button label="Not now" variant="ghost" onPress={() => setDisclosure(false)} />
        </View>
      </BottomSheet>
    </Screen>
  );
}
