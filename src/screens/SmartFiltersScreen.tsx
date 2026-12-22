import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BottomSheet, Button, Chip, EmptyState, NumberField, PressableScale, RuleResultRow, Screen, Section, Segmented, T, Toggle, VerdictPill, useTheme, Banner } from '../design';
import { PLATFORMS } from '../domain/defaults';
import { buildRules, describeRule, evaluateOffer, effectiveThresholds, THRESHOLD_KEYS, thresholdLabel, METRICS, strictnessLabel } from '../domain/rules';
import { PlatformId, PLATFORM_IDS, RideOffer, ThresholdKey } from '../domain/types';
import { makeCalcContext } from '../hooks/engine';
import { RootStackParamList } from '../navigation/types';
import { useSettings } from '../state/settingsStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Scope = 'all' | PlatformId;

const STEP: Record<ThresholdKey, { suffix: string; prefix?: string }> = {
  minFare: { prefix: '₹', suffix: '' },
  minPerKm: { prefix: '₹', suffix: '/km' },
  minPerHour: { prefix: '₹', suffix: '/h' },
  maxPickupKm: { suffix: 'km' },
  maxPickupMin: { suffix: 'min' },
  minNetProfit: { prefix: '₹', suffix: '' },
};

export function SmartFiltersScreen() {
  const nav = useNavigation<Nav>();
  const { c } = useTheme();
  const filters = useSettings(s => s.filters);
  const setGlobal = useSettings(s => s.setGlobalThreshold);
  const setStrict = useSettings(s => s.setStrictness);
  const setOverride = useSettings(s => s.setPlatformOverride);
  const setOption = useSettings(s => s.setFilterOption);
  const upsert = useSettings(s => s.upsertCustomRule);
  const [scope, setScope] = useState<Scope>('all');
  const [test, setTest] = useState(false);

  const eff = scope === 'all' ? filters.global : effectiveThresholds(filters, scope);
  const overrides = scope === 'all' ? {} : filters.platformOverrides[scope] ?? {};

  const setValue = (k: ThresholdKey, v: number | null) => (scope === 'all' ? setGlobal(k, v) : setOverride(scope, { [k]: v }));

  return (
    <Screen back testID="screen-filters" kicker="Rules engine" title="Smart filters" right={<Button testID="filters-test" label="Test" small full={false} variant="ghost" icon="flask" onPress={() => setTest(true)} />}>
      <T v="small" color="muted" style={{ marginBottom: 12 }}>
        Every offer is checked against these rules. <T v="small" color="text">Required</T> rules reject an offer when they fail. <T v="small" color="text">Preferred</T> rules downgrade it to Review. A rule RidePilot cannot measure never counts as a pass.
      </T>
      <Segmented testID="filters-scope" value={scope} onChange={v => setScope(v as Scope)} options={[{ value: 'all', label: 'All' }, ...PLATFORM_IDS.map(id => ({ value: id, label: PLATFORMS[id].name }))]} />
      {scope !== 'all' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
          <T v="small" color="muted">{Object.keys(overrides).length ? `${Object.keys(overrides).length} override(s) for ${PLATFORMS[scope].name}` : `Using the global values for ${PLATFORMS[scope].name}`}</T>
          {Object.keys(overrides).length ? <Button testID="filters-reset-override" label="Reset" small full={false} variant="ghost" onPress={() => setOverride(scope, null)} /> : null}
        </View>
      ) : null}

      <Section index="01" title="Thresholds">
        {THRESHOLD_KEYS.map(k => {
          const overridden = scope !== 'all' && k in overrides;
          const s = STEP[k];
          return (
            <View key={k} style={{ borderBottomWidth: 1, borderBottomColor: c.line, paddingBottom: 8, marginBottom: 8 }}>
              <NumberField testID={`th-${k}`} label={`${thresholdLabel(k)}${overridden ? ' · override' : ''}`} prefix={s.prefix} suffix={s.suffix || undefined} allowEmpty value={eff[k]} onChange={v => setValue(k, v)} hint={eff[k] === null ? 'Not used' : undefined} />
              {eff[k] !== null ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: -4 }}>
                  {(['must', 'prefer'] as const).map(st => <Chip key={st} testID={`th-${k}-${st}`} label={strictnessLabel(st)} selected={filters.strictness[k] === st} onPress={() => setStrict(k, st)} />)}
                </View>
              ) : null}
            </View>
          );
        })}
        {scope === 'all' ? <T v="caption" color="dim">Required/Preferred applies to every platform. Per-platform tabs only change the numbers.</T> : null}
      </Section>

      <Section index="02" title="How it is measured">
        <T v="label" color="muted" style={{ marginBottom: 6 }}>₹/km uses</T>
        <Segmented testID="opt-perkm" value={filters.perKmBasis} onChange={v => setOption({ perKmBasis: v })} options={[{ value: 'total', label: 'Pickup + trip km' }, { value: 'trip', label: 'Trip km only' }]} />
        <T v="label" color="muted" style={{ marginTop: 16, marginBottom: 6 }}>₹/km and ₹/hour use</T>
        <Segmented testID="opt-basis" value={filters.earningsBasis} onChange={v => setOption({ earningsBasis: v })} options={[{ value: 'gross', label: 'Gross fare' }, { value: 'net', label: 'Net (after costs)' }]} />
        <View style={{ marginTop: 16 }}>
          <NumberField testID="opt-speed" label="Assumed speed" suffix="km/h" min={5} max={80} value={filters.assumedSpeedKmph} onChange={v => v !== null && setOption({ assumedSpeedKmph: v })} hint="Used to estimate time when the app does not show it. Estimates are labelled." />
        </View>
      </Section>

      <Section index="03" title="Custom rules" action={<PressableScale testID="rule-add" accessibilityRole="button" accessibilityLabel="Add a custom rule" onPress={() => nav.navigate('RuleEditor')}><T v="label" color="accent">Add rule</T></PressableScale>}>
        {filters.customRules.length === 0 ? (
          <EmptyState icon="sliders" title="No custom rules" body="Add rules such as 'trip at least 3 km' or 'pickup no more than 2 km' for one platform or all." action={<Button testID="rule-add-empty" label="Add a rule" icon="plus" variant="ghost" onPress={() => nav.navigate('RuleEditor')} />} />
        ) : (
          filters.customRules.map((r, i) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: c.line, paddingVertical: 12 }}>
              <PressableScale testID={`rule-${i}`} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={`Edit ${r.label || METRICS[r.metric].name}`} onPress={() => nav.navigate('RuleEditor', { id: r.id })}>
                <T v="bodyStrong" color={r.enabled ? 'text' : 'dim'}>{r.label || METRICS[r.metric].name}</T>
                <T v="caption" color="muted">{describeRule(r)} · {r.platform === 'any' ? 'all platforms' : PLATFORMS[r.platform].name}</T>
              </PressableScale>
              <Toggle testID={`rule-${i}-toggle`} label="" value={r.enabled} onChange={v => upsert({ ...r, enabled: v })} />
            </View>
          ))
        )}
      </Section>

      <TestSheet visible={test} onClose={() => setTest(false)} scope={scope} />
      <View style={{ height: 8 }} />
      <Banner kind="info" title="Rules never accept for you by themselves" body="They only score offers. Auto-accept is a separate switch on each platform and only acts when an offer passes everything here." />
    </Screen>
  );
}

function TestSheet({ visible, onClose, scope }: { visible: boolean; onClose: () => void; scope: Scope }) {
  const filters = useSettings(s => s.filters);
  const vehicle = useSettings(s => s.vehicle);
  const platforms = useSettings(s => s.platforms);
  const [platform, setPlatform] = useState<PlatformId>(scope === 'all' ? 'rapido' : scope);
  const [fare, setFare] = useState<number | null>(120);
  const [pickup, setPickup] = useState<number | null>(1.2);
  const [trip, setTrip] = useState<number | null>(5);
  const [mins, setMins] = useState<number | null>(null);
  const offer: RideOffer = useMemo(
    () => ({ id: 'test', platform, receivedAt: Date.now(), source: 'manual', fare, pickupLocation: null, destination: null, pickupDistanceKm: pickup, pickupEtaMin: null, tripDistanceKm: trip, tripDurationMin: mins, rideType: null, confidence: 1 }),
    [platform, fare, pickup, trip, mins],
  );
  const ev = useMemo(() => evaluateOffer(offer, buildRules(filters, platform), makeCalcContext(vehicle, filters, platforms, platform)), [offer, filters, vehicle, platforms, platform]);
  return (
    <BottomSheet testID="test-sheet" visible={visible} onClose={onClose} title="Test your rules">
      <T v="small" color="muted" style={{ marginBottom: 12 }}>Enter a made-up offer to see exactly how your rules judge it. Nothing is saved.</T>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {PLATFORM_IDS.map(id => <Chip key={id} testID={`test-p-${id}`} label={PLATFORMS[id].name} selected={platform === id} onPress={() => setPlatform(id)} />)}
      </View>
      <NumberField testID="test-fare" label="Fare" prefix="₹" allowEmpty value={fare} onChange={setFare} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><NumberField testID="test-pickup" label="Pickup" suffix="km" allowEmpty value={pickup} onChange={setPickup} /></View>
        <View style={{ flex: 1 }}><NumberField testID="test-trip" label="Trip" suffix="km" allowEmpty value={trip} onChange={setTrip} /></View>
      </View>
      <NumberField testID="test-mins" label="Trip minutes (optional)" suffix="min" allowEmpty value={mins} onChange={setMins} />
      <View style={{ marginBottom: 12 }}><VerdictPill verdict={ev.verdict} big /></View>
      <T v="small" color="muted" style={{ marginBottom: 8 }}>{ev.headline}</T>
      {ev.results.map(r => <RuleResultRow key={r.ruleId} r={r} />)}
    </BottomSheet>
  );
}
