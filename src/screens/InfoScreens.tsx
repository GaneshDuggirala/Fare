import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Banner, Button, KV, PressableScale, Screen, Section, T, Icon, useTheme } from '../design';
import { LogoMark } from '../design/Logo';
import { RootStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const FAQ: { q: string; a: string }[] = [
  { q: 'RidePilot is not seeing any offers', a: 'Check Permissions: Notification access must be on, and the driver app\'s own notifications must be allowed. Go online in the driver app, then use "Send a simulated offer" on the platform page to confirm RidePilot itself works.' },
  { q: 'The Notification access switch is greyed out', a: 'Android 13+ restricts apps installed from a file. Open Android app settings for RidePilot, tap the ⋮ menu and choose "Allow restricted settings".' },
  { q: 'Offers are missed when the phone is locked or the app is closed', a: 'Your phone\'s battery manager is likely stopping RidePilot. Set Battery to Unrestricted and allow Autostart (see Permissions → Stay alive in the background).' },
  { q: 'An offer shows no distance or the wrong numbers', a: 'Some offer cards only show a fare. RidePilot never guesses: missing values are marked Unknown and the verdict becomes Review. Open Detection Lab to see how a screen was read.' },
  { q: 'What does Go / Review / Skip mean?', a: 'Go: every rule passes. Review: a Preferred rule failed or a value is unknown. Skip: a Required rule failed. Tap any offer to see each rule and why.' },
  { q: 'What does auto-accept do?', a: 'If you switch it on for a platform, RidePilot taps the yellow Accept button on the pop-up, once per ride, when the fare is at least the minimum you set (price only). It needs the Accessibility permission, records each accepted ride in History, and you can turn it off any time. Platforms\' terms may not allow automation: it is your decision and your risk.' },
  { q: 'Auto-accept did not tap', a: 'It only acts on offers read from the live screen (the app card or the pop-up over your home screen), not notifications, with screen reading on, the platform enabled and on duty, and at most once every 20 seconds after a successful tap. If a driver-app update renamed its button, tell us in Detection Lab output.' },
  { q: 'Are the deductions real?', a: 'No. Platforms do not share their deductions. RidePilot uses the commission % you enter and labels it as an estimate.' },
  { q: 'Is my data uploaded?', a: 'Never. RidePilot has no server and the release app has no internet permission.' },
];

export function HelpScreen() {
  const nav = useNavigation<Nav>();
  const [open, setOpen] = useState<number | null>(null);
  const { c } = useTheme();
  return (
    <Screen back testID="screen-help" kicker="Support" title="Help">
      <Section index="01" title="Common questions">
        {FAQ.map((f, i) => (
          <View key={f.q} style={{ borderBottomWidth: 1, borderBottomColor: c.line }}>
            <PressableScale testID={`faq-${i}`} accessibilityRole="button" accessibilityState={{ expanded: open === i }} onPress={() => setOpen(open === i ? null : i)} scaleTo={0.995}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 }}>
                <View style={{ flex: 1 }}><T v="bodyStrong">{f.q}</T></View>
                <Icon name={open === i ? 'chevD' : 'chevR'} size={18} color={c.dim} />
              </View>
            </PressableScale>
            {open === i ? <T v="small" color="muted" style={{ paddingBottom: 16 }}>{f.a}</T> : null}
          </View>
        ))}
      </Section>
      <Section index="02" title="Fix it yourself">
        <View style={{ gap: 8 }}>
          <Button testID="help-permissions" label="Check permissions" icon="shield" variant="secondary" onPress={() => nav.navigate('Permissions')} />
          <Button testID="help-platforms" label="Platform status" icon="link" variant="secondary" onPress={() => nav.navigate('Platforms')} />
          <Button testID="help-lab" label="Detection Lab" icon="flask" variant="ghost" onPress={() => nav.navigate('DetectionLab')} />
        </View>
      </Section>
    </Screen>
  );
}

export function AboutScreen() {
  return (
    <Screen back testID="screen-about" kicker="RidePilot" title="About">
      <View style={{ alignItems: 'flex-start', marginBottom: 16 }}><LogoMark size={72} /></View>
      <T v="h2">RidePilot</T>
      <T v="small" color="muted" style={{ marginTop: 4 }}>Smarter decisions for Rapido, Uber and Ola drivers.</T>
      <Section index="01" title="Version">
        <KV k="Version" v="1.0.0" />
        <KV k="Data" v="On this phone only" />
        <KV k="Network" v="None (release build)" />
        <KV k="Licence" v="MIT" />
      </Section>
      <Section index="02" title="Please note">
        <Banner kind="info" title="Not affiliated" body="RidePilot is an independent tool. It is not made, endorsed or supported by Rapido, Uber or Ola. Names belong to their owners." />
        <View style={{ height: 12 }} />
        <Banner kind="warn" title="Estimates, not guarantees" body="Fuel, maintenance and deductions are estimates from numbers you enter. Platforms do not share their real deductions. Verify with your platform earnings." />
        <View style={{ height: 12 }} />
        <Banner kind="warn" title="Automation and platform terms" body="Optional auto-accept taps the driver app's Accept button on your behalf. Platforms may restrict automation. You are responsible for how you use it." />
      </Section>
    </Screen>
  );
}
