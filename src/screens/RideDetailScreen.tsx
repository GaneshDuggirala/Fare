import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Banner, BottomSheet, Button, EmptyState, Grid, KV, Metric, NumberField, PlatformMark, Screen, Section, T, VerdictPill, useConfirm, Segmented, haptic } from '../design';
import { rideDeduction, rideGross, rideKm, rideMinutes, rideNet, rideVehicleCost } from '../domain/analytics';
import { PLATFORMS } from '../domain/defaults';
import { formatDateLong, formatKm, formatMinutes, formatPerHour, formatPerKm, formatRupees, formatTime } from '../domain/format';
import { RideStatus } from '../domain/types';
import { RootStackParamList } from '../navigation/types';
import { useData } from '../state/dataStore';
import { useUi } from '../state/uiStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function RideDetailScreen() {
  const nav = useNavigation<Nav>();
  const { id } = useRoute<RouteProp<RootStackParamList, 'RideDetail'>>().params;
  const ride = useData(s => s.rides.find(r => r.id === id) ?? null);
  const update = useData(s => s.updateRide);
  const del = useData(s => s.deleteRide);
  const toast = useUi(s => s.toast);
  const { ask, node } = useConfirm();
  const [sheet, setSheet] = useState(false);
  const [earn, setEarn] = useState<number | null>(null);
  const [km, setKm] = useState<number | null>(null);
  const [min, setMin] = useState<number | null>(null);
  const [tip, setTip] = useState<number | null>(0);

  if (!ride) {
    return (
      <Screen back title="Ride" testID="screen-ride-detail">
        <EmptyState icon="history" title="Ride not found" body="It may have been deleted." action={<Button label="Back to history" variant="ghost" onPress={() => nav.navigate('Main', { screen: 'History' })} />} />
      </Screen>
    );
  }
  const pl = PLATFORMS[ride.platform];
  const gross = rideGross(ride);
  const net = rideNet(ride);
  const kmTotal = rideKm(ride);
  const mins = rideMinutes(ride);
  const diff = ride.actualEarnings !== null ? ride.actualEarnings - ride.fare : null;

  const openSheet = () => {
    setEarn(ride.actualEarnings ?? ride.fare);
    setKm(ride.actualKm ?? (kmTotal || null));
    setMin(ride.actualMin ?? (mins || null));
    setTip(ride.tip || 0);
    setSheet(true);
  };
  const setStatus = (status: RideStatus) => {
    update(ride.id, { status });
    haptic('success');
    toast('success', `Marked as ${status}`);
  };

  return (
    <Screen
      back
      testID="screen-ride-detail"
      kicker={`${pl.name}${ride.rideType ? ` · ${ride.rideType}` : ''}`}
      title="Ride details"
      right={<PlatformMark id={ride.platform} size={28} />}
      footer={
        ride.status === 'accepted' ? (
          <View style={{ gap: 8 }}>
            <Button testID="ride-complete" label="Mark completed" onPress={openSheet} />
            <Button testID="ride-cancel" label="It was cancelled" variant="ghost" onPress={() => setStatus('cancelled')} />
          </View>
        ) : undefined
      }>
      {node}
      <T v="display" testID="ride-gross">{formatRupees(gross)}</T>
      <T v="small" color="muted" style={{ marginTop: 6 }}>{formatDateLong(ride.at)} · {formatTime(ride.at)} · {ride.status}{ride.manual ? ' · entered manually' : ''}</T>
      {ride.verdict ? <View style={{ marginTop: 12 }}><VerdictPill verdict={ride.verdict} /></View> : null}
      {ride.status === 'accepted' ? <View style={{ marginTop: 16 }}><Banner kind="info" title="Ride in progress" body="When the trip ends, mark it completed and enter what the platform actually paid." /></View> : null}

      <Section index="01" title="Route">
        <KV k="Pickup" v={ride.pickupLocation ?? 'Not recorded'} sub={formatKm(ride.pickupKm)} />
        <KV k="Destination" v={ride.destination ?? 'Not recorded'} sub={formatKm(ride.tripKm)} />
        <KV k="Distance" v={formatKm(kmTotal || null)} sub={ride.actualKm !== null ? 'actual' : 'estimated'} strong />
        <KV k="Duration" v={formatMinutes(mins || null)} sub={ride.actualMin !== null ? 'actual' : 'estimated'} />
      </Section>

      <Section index="02" title="Earnings breakdown">
        <KV k={ride.actualEarnings !== null ? 'Payout (actual)' : 'Fare (estimated)'} v={formatRupees(ride.actualEarnings ?? ride.fare, 2)} strong />
        {ride.tip > 0 ? <KV k="Tip" v={`+ ${formatRupees(ride.tip, 2)}`} /> : null}
        <KV k="Platform deduction" v={ride.actualEarnings !== null ? 'Already in payout' : `− ${formatRupees(rideDeduction(ride), 2)}`} sub={ride.actualEarnings !== null ? undefined : 'Your estimate, not an actual charge'} />
        <KV k="Fuel (estimated)" v={`− ${formatRupees(ride.fuelCost, 2)}`} />
        <KV k="Maintenance (estimated)" v={`− ${formatRupees(ride.maintenance, 2)}`} />
        <KV k="Net earnings" v={formatRupees(net, 2)} strong color={net < 0 ? 'error' : 'text'} />
        <View style={{ marginTop: 16 }}>
          <Grid>
            <Metric label="Per km" value={formatPerKm(kmTotal > 0 ? gross / kmTotal : null)} />
            <Metric label="Per hour" value={formatPerHour(mins > 0 ? gross / (mins / 60) : null)} />
          </Grid>
        </View>
        <T v="caption" color="dim" style={{ marginTop: 10 }}>Vehicle cost {formatRupees(rideVehicleCost(ride), 2)} is an estimate from your vehicle settings at the time of the ride.</T>
      </Section>

      <Section index="03" title="Reconciliation">
        {ride.reconciledAt ? (
          <Banner kind="success" title="Reconciled with the actual payout" body={diff === null ? undefined : `Payout was ${diff >= 0 ? '+' : '−'}${formatRupees(Math.abs(diff), 2)} versus the estimated fare.`} />
        ) : (
          <T v="small" color="muted" style={{ marginBottom: 12 }}>Compare the estimate with what the platform actually paid so your analytics reflect reality.</T>
        )}
        <View style={{ marginTop: 12 }}>
          <Button testID="ride-reconcile" label={ride.reconciledAt ? 'Edit actual figures' : 'Reconcile with actual earnings'} variant="secondary" icon="check" onPress={openSheet} disabled={ride.status === 'skipped' || ride.status === 'cancelled'} />
        </View>
      </Section>

      <Section index="04" title="Manage">
        {ride.status !== 'accepted' ? (
          <View style={{ marginBottom: 16 }}>
            <Segmented testID="ride-status" value={ride.status} onChange={s => setStatus(s)} options={[{ value: 'completed', label: 'Done' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'skipped', label: 'Skipped' }]} />
          </View>
        ) : null}
        <Button testID="ride-delete" label="Delete ride" variant="danger" icon="trash" onPress={() => ask({ title: 'Delete this ride?', body: 'It is removed from history and analytics. This cannot be undone.', confirmLabel: 'Delete', danger: true }, () => { del(ride.id); toast('success', 'Ride deleted'); nav.goBack(); })} />
      </Section>

      <BottomSheet testID="reconcile-sheet" visible={sheet} onClose={() => setSheet(false)} title="Actual figures">
        <T v="small" color="muted" style={{ marginBottom: 12 }}>Enter what the platform actually paid for this ride (after its own deductions).</T>
        <NumberField testID="rec-earn" label="Actual payout" prefix="₹" value={earn} onChange={setEarn} />
        <NumberField testID="rec-tip" label="Tip (if separate)" prefix="₹" allowEmpty value={tip} onChange={setTip} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><NumberField testID="rec-km" label="Distance" suffix="km" allowEmpty value={km} onChange={setKm} /></View>
          <View style={{ flex: 1 }}><NumberField testID="rec-min" label="Minutes" suffix="min" allowEmpty value={min} onChange={setMin} /></View>
        </View>
        <Button
          testID="rec-save"
          label="Save as completed"
          disabled={earn === null}
          onPress={() => {
            update(ride.id, { status: 'completed', actualEarnings: earn, actualKm: km, actualMin: min, tip: tip ?? 0, reconciledAt: Date.now() });
            haptic('success');
            toast('success', 'Ride reconciled');
            setSheet(false);
          }}
        />
      </BottomSheet>
    </Screen>
  );
}
