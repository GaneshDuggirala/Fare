import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BottomSheet, Button, Chip, EmptyState, Field, IconButton, NumberField, PlatformMark, PressableScale, Screen, Segmented, SkeletonList, T, useTheme, Icon } from '../design';
import { rideGross, rideNet } from '../domain/analytics';
import { PLATFORMS } from '../domain/defaults';
import { addDays, formatDate, formatKm, formatRupees, formatTime, startOfDay } from '../domain/format';
import { activeFilterCount, EMPTY_HISTORY_FILTER, filterRides, groupByDay, HistoryFilter } from '../domain/history';
import { PLATFORM_IDS, RideRecord, RideStatus } from '../domain/types';
import { RootStackParamList } from '../navigation/types';
import { useData } from '../state/dataStore';
import { useUi } from '../state/uiStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const STATUSES: RideStatus[] = ['completed', 'accepted', 'cancelled', 'skipped'];
const RANGES = [
  { k: 'any', label: 'Any time' },
  { k: 'today', label: 'Today' },
  { k: '7d', label: '7 days' },
  { k: '30d', label: '30 days' },
] as const;

export function RideRow({ r, onPress, testID }: { r: RideRecord; onPress: () => void; testID?: string }) {
  const { c } = useTheme();
  const net = rideNet(r);
  const col = r.status === 'completed' ? c.text : r.status === 'cancelled' ? c.error : r.status === 'skipped' ? c.dim : c.warn;
  const km = (r.tripKm ?? 0) + (r.pickupKm ?? 0);
  return (
    <PressableScale testID={testID} accessibilityRole="button" accessibilityLabel={`${PLATFORMS[r.platform].name} ride, ${formatRupees(rideGross(r))}, ${r.status}`} onPress={onPress} scaleTo={0.99}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.line }}>
        <PlatformMark id={r.platform} size={26} />
        <View style={{ flex: 1 }}>
          <T v="bodyStrong" numberOfLines={1}>{r.destination ?? r.pickupLocation ?? `${PLATFORMS[r.platform].name} ${r.rideType ?? 'ride'}`}</T>
          <T v="caption" color="muted">{formatTime(r.at)} · {formatKm(km || null)} · {r.status}{r.manual ? ' · manual' : ''}{r.reconciledAt ? ' · reconciled' : ''}</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="numSm" style={{ color: col }}>{formatRupees(rideGross(r))}</T>
          {r.status === 'completed' ? <T v="caption" color={net < 0 ? 'error' : 'dim'}>net {formatRupees(net)}</T> : null}
        </View>
      </View>
    </PressableScale>
  );
}

export function HistoryScreen() {
  const nav = useNavigation<Nav>();
  const { c } = useTheme();
  const rides = useData(s => s.rides);
  const ready = useUi(s => s.ready);
  const [f, setF] = useState<HistoryFilter>(EMPTY_HISTORY_FILTER);
  const [sheet, setSheet] = useState(false);
  const [range, setRange] = useState<(typeof RANGES)[number]['k']>('any');
  const list = useMemo(() => filterRides(rides, f), [rides, f]);
  const groups = useMemo(() => groupByDay(list), [list]);
  const count = activeFilterCount(f);

  const setRangeKey = (k: (typeof RANGES)[number]['k']) => {
    setRange(k);
    const now = Date.now();
    if (k === 'any') setF(p => ({ ...p, from: null, to: null }));
    else if (k === 'today') setF(p => ({ ...p, from: startOfDay(now), to: addDays(startOfDay(now), 1) }));
    else setF(p => ({ ...p, from: addDays(startOfDay(now), k === '7d' ? -6 : -29), to: addDays(startOfDay(now), 1) }));
  };
  const toggle = <V,>(arr: V[], v: V) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);

  return (
    <Screen tabScreen testID="screen-history" kicker={`${rides.length} records`} title="History" right={<IconButton testID="history-add" icon="plus" label="Add ride" onPress={() => nav.navigate('AddRide')} />}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field testID="history-search" label="Search" placeholder="Place, platform, note…" value={f.query} onChangeText={q => setF(p => ({ ...p, query: q }))} />
        </View>
        <View style={{ marginBottom: 16 }}>
          <PressableScale testID="history-filter-btn" accessibilityRole="button" accessibilityLabel={`Filters, ${count} active`} onPress={() => setSheet(true)} style={{ width: 52, height: 52, borderWidth: 1, borderColor: count ? c.accent : c.lineStrong, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="filter" size={22} color={count ? c.accentText : c.text} />
            {count > 0 ? (
              <View style={{ position: 'absolute', top: -6, right: -6, backgroundColor: c.accent, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
                <T v="caption" color="ink" style={{ fontSize: 11 }}>{count}</T>
              </View>
            ) : null}
          </PressableScale>
        </View>
      </View>

      {!ready ? (
        <SkeletonList rows={6} />
      ) : groups.length === 0 ? (
        rides.length === 0 ? (
          <EmptyState icon="history" title="No rides yet" body="Rides you accept from an offer, or add manually, are kept here with a full earnings breakdown." action={<Button testID="history-empty-add" label="Add a ride" icon="plus" variant="ghost" onPress={() => nav.navigate('AddRide')} />} />
        ) : (
          <EmptyState icon="search" title="Nothing matches" body="No ride fits the search and filters you chose." action={<Button testID="history-reset" label="Clear search & filters" variant="ghost" onPress={() => { setF(EMPTY_HISTORY_FILTER); setRange('any'); }} />} />
        )
      ) : (
        groups.map(g => (
          <View key={g.key} style={{ marginBottom: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.lineStrong }}>
              <T v="label" color="muted">{formatDate(g.title)}</T>
              <T v="label" color="accent">{formatRupees(g.total)}</T>
            </View>
            {g.rides.map((r, i) => <RideRow key={r.id} testID={`ride-row-${i}`} r={r} onPress={() => nav.navigate('RideDetail', { id: r.id })} />)}
          </View>
        ))
      )}

      <BottomSheet testID="history-sheet" visible={sheet} onClose={() => setSheet(false)} title="Filter history">
        <T v="label" color="muted" style={{ marginBottom: 8 }}>Platform</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {PLATFORM_IDS.map(id => <Chip key={id} testID={`hf-p-${id}`} label={PLATFORMS[id].name} selected={f.platforms.includes(id)} onPress={() => setF(p => ({ ...p, platforms: toggle(p.platforms, id) }))} />)}
        </View>
        <T v="label" color="muted" style={{ marginBottom: 8 }}>Status</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {STATUSES.map(s => <Chip key={s} testID={`hf-s-${s}`} label={s} selected={f.statuses.includes(s)} onPress={() => setF(p => ({ ...p, statuses: toggle(p.statuses, s) }))} />)}
        </View>
        <T v="label" color="muted" style={{ marginBottom: 8 }}>Date</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {RANGES.map(r => <Chip key={r.k} testID={`hf-d-${r.k}`} label={r.label} selected={range === r.k} onPress={() => setRangeKey(r.k)} />)}
        </View>
        <T v="label" color="muted" style={{ marginBottom: 8 }}>Profitability</T>
        <View style={{ marginBottom: 16 }}>
          <Segmented testID="hf-profit" value={f.profitability} onChange={v => setF(p => ({ ...p, profitability: v }))} options={[{ value: 'any', label: 'Any' }, { value: 'profitable', label: 'Profit' }, { value: 'loss', label: 'Loss' }, { value: 'high', label: 'High' }]} />
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><NumberField testID="hf-minfare" label="Min fare" prefix="₹" allowEmpty value={f.minFare} onChange={v => setF(p => ({ ...p, minFare: v }))} /></View>
          <View style={{ flex: 1 }}><NumberField testID="hf-maxfare" label="Max fare" prefix="₹" allowEmpty value={f.maxFare} onChange={v => setF(p => ({ ...p, maxFare: v }))} /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><NumberField testID="hf-minkm" label="Min km" suffix="km" allowEmpty value={f.minKm} onChange={v => setF(p => ({ ...p, minKm: v }))} /></View>
          <View style={{ flex: 1 }}><NumberField testID="hf-maxkm" label="Max km" suffix="km" allowEmpty value={f.maxKm} onChange={v => setF(p => ({ ...p, maxKm: v }))} /></View>
        </View>
        <T v="small" color="muted" style={{ marginBottom: 12 }}>{list.length} of {rides.length} rides match.</T>
        <View style={{ gap: 8 }}>
          <Button testID="hf-apply" label={`Show ${list.length} rides`} onPress={() => setSheet(false)} />
          <Button testID="hf-clear" label="Reset all" variant="ghost" onPress={() => { setF(EMPTY_HISTORY_FILTER); setRange('any'); }} />
        </View>
      </BottomSheet>
    </Screen>
  );
}
