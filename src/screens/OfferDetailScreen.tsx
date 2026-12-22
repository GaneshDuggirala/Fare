import React from 'react';
import { View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Banner, Button, EmptyState, Grid, KV, Metric, PlatformMark, RuleResultRow, Screen, Section, T, VerdictPill, useConfirm, haptic } from '../design';
import { PLATFORMS } from '../domain/defaults';
import { formatKm, formatMinutes, formatPerHour, formatPerKm, formatRupees, formatTime, formatDateLong } from '../domain/format';
import { useCalcFor, useEvaluation } from '../hooks/engine';
import { importInbox } from '../hooks/integration';
import { Native } from '../native/RidePilotNative';
import { RootStackParamList } from '../navigation/types';
import { useData } from '../state/dataStore';
import { useUi } from '../state/uiStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function OfferDetailScreen() {
  const nav = useNavigation<Nav>();
  const { id } = useRoute<RouteProp<RootStackParamList, 'OfferDetail'>>().params;
  const offer = useData(s => s.offers.find(o => o.id === id) ?? null);
  const nativeVerdict = useData(s => s.nativeVerdicts[id]);
  const record = useData(s => s.recordFromOffer);
  const remove = useData(s => s.removeOffer);
  const toast = useUi(s => s.toast);
  const ev = useEvaluation(offer);
  const calc = useCalcFor(offer?.platform ?? 'rapido');
  const { ask, node } = useConfirm();

  // A tapped alert may arrive before the inbox was imported.
  React.useEffect(() => {
    if (!offer) void importInbox();
  }, [offer]);

  if (!offer || !ev) {
    return (
      <Screen back title="Offer" testID="screen-offer-detail">
        <EmptyState icon="offers" title="Offer not found" body="It may have been cleared from the feed. Detected offers are kept for the most recent 150." action={<Button label="Back to offers" variant="ghost" onPress={() => nav.navigate('Main', { screen: 'Offers' })} />} />
      </Screen>
    );
  }
  const p = ev.profitability;
  const pl = PLATFORMS[offer.platform];
  const stale = !offer.withdrawnAt && Date.now() - offer.receivedAt > 90_000;

  const open = async () => {
    const r = await Native.launchPlatformApp(offer.platform);
    if (!r.ok || !r.value) toast('error', `${pl.appName} is not installed or cannot be opened.`);
  };
  const decide = (status: 'accepted' | 'skipped') => {
    const rec = record(offer, status, ev.verdict, calc);
    haptic('success');
    toast('success', status === 'accepted' ? 'Saved as an accepted ride. Complete it when the trip ends.' : 'Saved as skipped.');
    if (status === 'accepted') nav.replace('RideDetail', { id: rec.id });
    else nav.goBack();
  };

  return (
    <Screen
      back
      testID="screen-offer-detail"
      kicker={`${pl.name}${offer.rideType ? ` · ${offer.rideType}` : ''}${offer.source === 'mock' ? ' · Simulated' : ''}`}
      title="Offer analysis"
      footer={
        offer.driverAction ? (
          <T v="bodyStrong" color="accent" align="center">You {offer.driverAction === 'accepted' ? 'accepted' : 'skipped'} this offer</T>
        ) : (
          <View style={{ gap: 8 }}>
            <Button testID="offer-open-app" label={`Open ${pl.appName}`} icon="external" onPress={open} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button testID="offer-accepted" label="I accepted it" variant="secondary" onPress={() => decide('accepted')} /></View>
              <View style={{ flex: 1 }}><Button testID="offer-skipped" label="I skipped it" variant="ghost" onPress={() => decide('skipped')} /></View>
            </View>
          </View>
        )
      }>
      {node}
      <View style={{ gap: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <VerdictPill verdict={ev.verdict} big />
          <PlatformMark id={offer.platform} size={30} />
        </View>
        <T v="display" testID="offer-fare">{offer.fare === null ? '₹ —' : formatRupees(offer.fare)}</T>
        <T v="small" color="muted">{formatDateLong(offer.receivedAt)} · {formatTime(offer.receivedAt)} · read from {offer.source === 'accessibility' ? 'screen' : offer.source === 'mock' ? 'simulation' : 'notification'}</T>
        {offer.withdrawnAt ? <Banner kind="warn" title="Withdrawn by the platform" body="The request was cancelled or expired. Do not rely on this analysis to accept it." /> : stale ? <Banner kind="info" title="This offer has probably expired" body="Driver apps usually keep a request open for under a minute." /> : null}
        {offer.confidence < 0.6 ? <Banner kind="warn" title="Partial information" body="The app showed only some details. Missing values are never guessed: open the platform app to see the rest." /> : null}
      </View>

      <Section index="01" title="Why this verdict">
        <T v="bodyStrong" style={{ marginBottom: 8 }}>{ev.verdict === 'ACCEPTABLE' ? 'Every rule you set is satisfied.' : ev.verdict === 'REJECT' ? 'A required rule failed.' : 'Nothing required failed, but some checks are missing or preferences were missed.'}</T>
        {ev.results.length === 0 ? <T v="small" color="muted">You have no active rules. Add some in Smart filters.</T> : ev.results.map(r => <RuleResultRow key={r.ruleId} r={r} />)}
        <View style={{ marginTop: 12 }}>
          <Button testID="offer-edit-rules" label="Edit rules" variant="ghost" small full={false} icon="sliders" onPress={() => nav.navigate('SmartFilters')} />
        </View>
      </Section>

      <Section index="02" title="Route">
        <KV k="Pickup" v={offer.pickupLocation ?? 'Not shown'} sub={`${formatKm(offer.pickupDistanceKm)}${offer.pickupEtaMin !== null ? ` · ${formatMinutes(offer.pickupEtaMin)}` : ''}`} />
        <KV k="Destination" v={offer.destination ?? 'Not shown'} sub={`${formatKm(offer.tripDistanceKm)}${offer.tripDurationMin !== null ? ` · ${formatMinutes(offer.tripDurationMin)}` : ''}`} />
        <KV k="Distance incl. pickup" v={formatKm(p.totalKm)} strong />
      </Section>

      <Section index="03" title="Profitability (estimate)">
        <Grid>
          <Metric label="Net earnings" value={p.netEarnings === null ? '—' : `≈${formatRupees(p.netEarnings)}`} color={p.netEarnings !== null && p.netEarnings < 0 ? 'error' : 'text'} />
          <Metric label="Per km" value={formatPerKm(p.perKm)} />
          <Metric label="Per hour" value={formatPerHour(p.perHour)} sub={p.durationEstimated ? 'duration estimated' : undefined} />
          <Metric label="Total time" value={formatMinutes(p.totalMin)} />
        </Grid>
        <View style={{ marginTop: 16 }}>
          <KV k="Gross fare" v={formatRupees(p.grossFare)} strong />
          <KV k="Fuel (estimated)" v={p.fuelCost === null ? '—' : `− ${formatRupees(p.fuelCost, 2)}`} sub="From your mileage and fuel price" />
          <KV k="Maintenance (estimated)" v={p.maintenance === null ? '—' : `− ${formatRupees(p.maintenance, 2)}`} sub="Your per-km allowance" />
          <KV k="Platform deduction (your estimate)" v={p.platformDeduction === null ? '—' : `− ${formatRupees(p.platformDeduction, 2)}`} sub={calc.commissionPct === null ? 'No commission set for this platform' : `${calc.commissionPct}% you entered`} />
          <KV k="Estimated net" v={p.netEarnings === null ? '—' : formatRupees(p.netEarnings, 2)} strong />
        </View>
        <T v="caption" color="dim" style={{ marginTop: 10 }}>These are estimates from numbers you entered, not actual platform deductions. Reconcile the real payout after the ride.</T>
      </Section>

      <Section index="04" title="Manage">
        <Button testID="offer-delete" label="Remove from feed" variant="danger" icon="trash" onPress={() => ask({ title: 'Remove this offer?', body: 'It disappears from the feed. Any ride you saved from it stays in history.', confirmLabel: 'Remove', danger: true }, () => { remove(offer.id); toast('success', 'Offer removed'); nav.goBack(); })} />
        {nativeVerdict ? <T v="caption" color="dim" style={{ marginTop: 10 }}>Alert shown while the app was closed: {nativeVerdict}</T> : null}
      </Section>
    </Screen>
  );
}
