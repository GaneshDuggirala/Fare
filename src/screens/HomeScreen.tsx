import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AnimatedNumber, BarChart, Button, Card, EmptyState, OfferCard, PlatformMark, PressableScale, Ring, Rule, Screen, Section, Stagger, T, Toggle, useTheme, Icon, Grid } from '../design';
import { PLATFORMS } from '../domain/defaults';
import { PLATFORM_IDS } from '../domain/types';
import { targetProgress } from '../domain/analytics';
import { formatPerHour, formatPerKm, formatRupees } from '../domain/format';
import { AutoAcceptControl } from './AutoAccept';
import { useEarnings } from '../hooks/earnings';
import { useEvaluation } from '../hooks/engine';
import { useIntegration } from '../hooks/integration';
import { RootStackParamList } from '../navigation/types';
import { useData } from '../state/dataStore';
import { useSettings } from '../state/settingsStore';
import { PlatformStatusDot, useSimulate } from './shared';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function HomeScreen() {
  const nav = useNavigation<Nav>();
  const { c } = useTheme();
  const name = useSettings(s => s.driver.name);
  const target = useSettings(s => s.driver.dailyTarget);
  const onDuty = useSettings(s => s.prefs.onDuty);
  const setPrefs = useSettings(s => s.setPrefs);
  const offers = useData(s => s.offers);
  const latest = offers.find(o => !o.withdrawnAt) ?? offers[0] ?? null;
  const ev = useEvaluation(latest);
  const today = useEarnings('day');
  const week = useEarnings('week');
  const integ = useIntegration();
  const sim = useSimulate();
  const progress = targetProgress(today.summary.net, target);
  const setupNeeded = !!integ.permissions && !integ.permissions.notificationListener;
  const bars = useMemo(() => week.series.map(p => ({ label: p.label, value: Math.max(0, p.net), highlight: new Date(p.from).toDateString() === new Date().toDateString() })), [week.series]);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <Screen tabScreen testID="screen-home" kicker={`${greet}${name ? `, ${name.split(' ')[0]}` : ''}`} title="Today" refreshing={integ.loading} onRefresh={integ.refresh} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><PressableScale testID="home-settings" accessibilityLabel="Open app settings" onPress={() => nav.navigate('AppSettings')} style={{ padding: 10 }}><Icon name="sliders" size={22} color={c.text} /></PressableScale></View>}>
      <Stagger i={0}>
        <Card accent={onDuty ? c.accent : c.dim}>
          <Toggle testID="duty-toggle" label={onDuty ? 'On duty — watching for offers' : 'Off duty — RidePilot is paused'} sub={onDuty ? 'Offers from your enabled platforms are scored instantly.' : 'No offers are read or alerted while you are off duty.'} value={onDuty} onChange={v => setPrefs({ onDuty: v })} />
        </Card>
      </Stagger>

      {setupNeeded ? (
        <Stagger i={1} style={{ marginTop: 12 }}>
          <Card accent={c.warn}>
            <T v="bodyStrong">Notification access is off</T>
            <T v="small" color="muted" style={{ marginTop: 4, marginBottom: 12 }}>Without it RidePilot cannot see offers from Rapido, Uber or Ola.</T>
            <Button testID="home-fix-access" label="Fix in 1 minute" variant="primary" small onPress={() => nav.navigate('Permissions')} />
          </Card>
        </Stagger>
      ) : null}

      <Section index="01" title="Earnings today">
        <Stagger i={2}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <AnimatedNumber value={Math.max(0, today.summary.net)} variant="display" />
              <T v="small" color="muted">net of estimated costs · {today.summary.rides} {today.summary.rides === 1 ? 'ride' : 'rides'}</T>
              <T v="small" color="muted">Gross {formatRupees(today.summary.gross)}</T>
            </View>
            <Ring value={progress} size={92} stroke={7}>
              <T v="numSm" testID="target-percent">{Math.round(progress * 100)}%</T>
              <T v="caption" color="dim">of {formatRupees(target)}</T>
            </Ring>
          </View>
        </Stagger>
      </Section>

      <Section title="Auto-accept">
        <AutoAcceptControl id="rapido" testID="home-auto-rapido" />
      </Section>

      <Section index="02" title="Latest offer" action={<PressableScale testID="home-all-offers" onPress={() => nav.navigate('Main', { screen: 'Offers' })}><T v="label" color="accent">All offers</T></PressableScale>}>
        {latest && ev ? (
          <View style={{ gap: 12 }}>
            <OfferCard testID="home-latest-offer" offer={latest} evaluation={ev} onPress={() => nav.navigate('OfferDetail', { id: latest.id })} />
            <Card>
              <T v="label" color="muted">Recommendation</T>
              <T v="bodyStrong" style={{ marginTop: 6 }}>{ev.verdict === 'ACCEPTABLE' ? 'Meets your rules.' : ev.verdict === 'REVIEW' ? 'Worth a look: something could not be checked or a preference was missed.' : 'Fails a required rule. Skipping is the safer call.'}</T>
              <T v="small" color="muted" style={{ marginTop: 4 }}>With auto-accept on, RidePilot taps Accept for fares at or above your minimum.</T>
            </Card>
          </View>
        ) : (
          <EmptyState icon="offers" title="No offers yet" body="Go online in Rapido, Uber or Ola. Detected offers appear here within a second." action={<Button testID="home-simulate" label="Simulate an offer" variant="ghost" icon="flask" loading={sim.busy} onPress={() => sim.run('rapido')} />} />
        )}
      </Section>

      <Section index="03" title="Platforms" action={<PressableScale testID="home-platforms" onPress={() => nav.navigate('Platforms')}><T v="label" color="accent">Manage</T></PressableScale>}>
        {PLATFORM_IDS.map((id, i) => (
          <PressableScale key={id} testID={`home-platform-${id}`} accessibilityRole="button" accessibilityLabel={`${PLATFORMS[id].name} connection`} onPress={() => nav.navigate('PlatformDetail', { id })} scaleTo={0.99}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12, borderBottomWidth: i < 2 ? 1 : 0, borderBottomColor: c.line }}>
              <PlatformMark id={id} />
              <T v="bodyStrong" style={{ flex: 1 }}>{PLATFORMS[id].name}</T>
              <PlatformStatusDot id={id} integ={integ} />
            </View>
          </PressableScale>
        ))}
      </Section>

      <Section index="04" title="This week">
        <BarChart data={bars} testID="home-chart" />
        <Rule style={{ marginTop: 16 }} />
        <Grid style={{ marginTop: 16 }}>
          <View><T v="label" color="muted">Per km</T><T v="num">{formatPerKm(week.summary.perKm)}</T></View>
          <View><T v="label" color="muted">Per hour</T><T v="num">{formatPerHour(week.summary.perHour)}</T></View>
        </Grid>
      </Section>

      <Section index="05" title="Quick actions">
        <Grid>
          <Button testID="qa-add-ride" label="Add ride" variant="secondary" icon="plus" onPress={() => nav.navigate('AddRide')} />
          <Button testID="qa-filters" label="Smart filters" variant="secondary" icon="sliders" onPress={() => nav.navigate('SmartFilters')} />
          <Button testID="qa-simulate" label="Simulate offer" variant="secondary" icon="flask" loading={sim.busy} onPress={() => sim.run('rapido')} />
          <Button testID="qa-vehicle" label="Vehicle" variant="secondary" icon="bike" onPress={() => nav.navigate('VehicleSettings')} />
        </Grid>
      </Section>
    </Screen>
  );
}
