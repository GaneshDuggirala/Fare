import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Banner, Button, Chip, EmptyState, OfferCard, Screen, SkeletonList, Stagger, T, useConfirm, IconButton } from '../design';
import { PLATFORMS } from '../domain/defaults';
import { PLATFORM_IDS, PlatformId, Verdict } from '../domain/types';
import { evaluateWithSettings } from '../hooks/engine';
import { importInbox, useIntegration } from '../hooks/integration';
import { RootStackParamList } from '../navigation/types';
import { useData } from '../state/dataStore';
import { useSettings } from '../state/settingsStore';
import { useUi } from '../state/uiStore';
import { useSimulate } from './shared';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type VFilter = 'ALL' | Verdict;

export function OffersScreen() {
  const nav = useNavigation<Nav>();
  const offers = useData(s => s.offers);
  const clear = useData(s => s.clearOffers);
  const vehicle = useSettings(s => s.vehicle);
  const filters = useSettings(s => s.filters);
  const platforms = useSettings(s => s.platforms);
  const toast = useUi(s => s.toast);
  const integ = useIntegration();
  const sim = useSimulate();
  const [vf, setVf] = useState<VFilter>('ALL');
  const [pf, setPf] = useState<PlatformId | 'ALL'>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const { ask, node } = useConfirm();

  const rows = useMemo(
    () => offers.map(o => ({ offer: o, ev: evaluateWithSettings(o, { vehicle, filters, platforms }) })).filter(r => (vf === 'ALL' || r.ev.verdict === vf) && (pf === 'ALL' || r.offer.platform === pf)),
    [offers, vehicle, filters, platforms, vf, pf],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const n = await importInbox();
    await integ.refresh();
    setRefreshing(false);
    toast('info', n > 0 ? `${n} new update${n === 1 ? '' : 's'}` : 'Up to date');
  }, [integ, toast]);

  const needsSetup = !!integ.permissions && !integ.permissions.notificationListener;

  return (
    <Screen
      tabScreen
      testID="screen-offers"
      kicker="Live feed"
      title="Offers"
      refreshing={refreshing}
      onRefresh={onRefresh}
      right={
        <View style={{ flexDirection: 'row' }}>
          <IconButton testID="offers-filters" icon="sliders" label="Smart filters" onPress={() => nav.navigate('SmartFilters')} />
          {offers.length > 0 ? <IconButton testID="offers-clear" icon="trash" label="Clear offers" onPress={() => ask({ title: 'Clear the offer feed?', body: 'This removes detected offers from the feed. Your ride history is not affected.', confirmLabel: 'Clear feed', danger: true }, () => { clear(); toast('success', 'Feed cleared'); })} /> : null}
        </View>
      }>
      {node}
      {needsSetup ? (
        <View style={{ marginBottom: 16 }}>
          <Banner kind="warn" title="Offers can't be detected yet" body="Turn on notification access so RidePilot can read offers from your driver apps." action={<Button testID="offers-fix" label="Open permissions" small variant="primary" full={false} onPress={() => nav.navigate('Permissions')} />} />
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        {(['ALL', 'ACCEPTABLE', 'REVIEW', 'REJECT'] as VFilter[]).map(v => (
          <Chip key={v} testID={`offers-v-${v}`} label={v === 'ALL' ? 'All' : v === 'ACCEPTABLE' ? 'Acceptable' : v === 'REVIEW' ? 'Review' : 'Reject'} selected={vf === v} onPress={() => setVf(v)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        <Chip label="Any platform" selected={pf === 'ALL'} onPress={() => setPf('ALL')} />
        {PLATFORM_IDS.map(id => (
          <Chip key={id} testID={`offers-p-${id}`} label={PLATFORMS[id].name} selected={pf === id} onPress={() => setPf(id)} />
        ))}
      </View>

      {integ.loading && offers.length === 0 ? (
        <SkeletonList />
      ) : rows.length === 0 ? (
        offers.length === 0 ? (
          <EmptyState
            icon="offers"
            title="Waiting for offers"
            body="Go online in your driver app. Detected offers show up here with a verdict and the reasoning behind it. You can also simulate one to see how it looks."
            action={
              <View style={{ gap: 8 }}>
                <Button testID="offers-simulate" label="Simulate an offer" icon="flask" variant="ghost" loading={sim.busy} onPress={() => sim.run('rapido')} />
              </View>
            }
          />
        ) : (
          <EmptyState icon="filter" title="No offers match" body="Try a different verdict or platform filter." action={<Button label="Reset filters" variant="ghost" onPress={() => { setVf('ALL'); setPf('ALL'); }} />} />
        )
      ) : (
        <View style={{ gap: 12 }}>
          {rows.map((r, i) => (
            <Stagger key={r.offer.id} i={i}>
              <OfferCard testID={`offer-card-${i}`} index={i} offer={r.offer} evaluation={r.ev} onPress={() => nav.navigate('OfferDetail', { id: r.offer.id })} />
            </Stagger>
          ))}
          <View style={{ gap: 8, marginTop: 8 }}>
            <Button testID="offers-simulate-more" label="Simulate another offer" icon="flask" variant="ghost" loading={sim.busy} onPress={() => sim.run(PLATFORM_IDS[Math.floor(Math.random() * 3)])} />
            <T v="caption" color="dim" align="center">Simulated offers are always labelled and never counted as real activity.</T>
          </View>
        </View>
      )}
    </Screen>
  );
}
