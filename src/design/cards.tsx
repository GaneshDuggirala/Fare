import React from 'react';
import { View } from 'react-native';
import { formatKm, formatMinutes, formatPerHour, formatPerKm, formatRupees, formatTime, relativeTime } from '../domain/format';
import { PLATFORMS } from '../domain/defaults';
import { Evaluation, RideOffer, RuleResult } from '../domain/types';
import { Icon } from './Icon';
import { PlatformMark, PressableScale, T, VerdictPill, verdictColor } from './primitives';
import { useTheme } from './theme';
import { radius, space } from './tokens';

export function Metric({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: 'text' | 'success' | 'warn' | 'error' | 'accent' }) {
  return (
    <View style={{ gap: 2 }}>
      <T v="label" color="muted">{label}</T>
      <T v="num" color={color ?? 'text'} numberOfLines={1}>{value}</T>
      {sub ? <T v="caption" color="dim">{sub}</T> : null}
    </View>
  );
}

export function KV({ k, v, strong, sub, color }: { k: string; v: string; strong?: boolean; sub?: string; color?: 'text' | 'success' | 'warn' | 'error' | 'muted' }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.line, gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T v={strong ? 'bodyStrong' : 'body'} color={strong ? 'text' : 'muted'}>{k}</T>
        {sub ? <T v="caption" color="dim">{sub}</T> : null}
      </View>
      <T v={strong ? 'numSm' : 'bodyStrong'} color={color ?? 'text'} style={{ textAlign: 'right', flexShrink: 1 }}>{v}</T>
    </View>
  );
}

export function RuleResultRow({ r }: { r: RuleResult }) {
  const { c } = useTheme();
  const col = r.outcome === 'pass' ? c.success : r.outcome === 'fail' ? (r.strictness === 'must' ? c.error : c.warn) : c.dim;
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.line }} accessibilityLabel={`${r.label}: ${r.outcome}. ${r.message}`}>
      <View style={{ width: 22, height: 22, borderWidth: 1.5, borderColor: col, alignItems: 'center', justifyContent: 'center', borderRadius: radius.xs }}>
        <Icon name={r.outcome === 'pass' ? 'check' : r.outcome === 'fail' ? 'close' : 'help'} size={14} color={col} stroke={2.4} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="bodyStrong">{r.label}</T>
          <T v="label" color={r.strictness === 'must' ? 'muted' : 'dim'}>{r.strictness === 'must' ? 'Required' : 'Preferred'}</T>
        </View>
        <T v="small" color="muted">{r.message}</T>
      </View>
    </View>
  );
}

export function OfferCard({ offer, evaluation, onPress, testID }: { offer: RideOffer; evaluation: Evaluation; onPress: () => void; index?: number; testID?: string }) {
  const { c } = useTheme();
  const p = evaluation.profitability;
  const col = verdictColor(c, evaluation.verdict);
  const stale = !!offer.withdrawnAt || Date.now() - offer.receivedAt > 90_000;
  return (
    <PressableScale testID={testID} accessibilityRole="button" accessibilityLabel={`${PLATFORMS[offer.platform].name} offer, ${formatRupees(offer.fare)}, ${evaluation.verdict}`} onPress={onPress} scaleTo={0.985}>
      <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderLeftWidth: 4, borderLeftColor: col, padding: space[4], gap: 14, opacity: offer.withdrawnAt ? 0.6 : 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PlatformMark id={offer.platform} size={24} />
            <View>
              <T v="bodyStrong">{PLATFORMS[offer.platform].name}{offer.rideType ? ` · ${offer.rideType}` : ''}</T>
              <T v="caption" color="dim">{offer.source === 'mock' ? 'Simulated · ' : ''}{formatTime(offer.receivedAt)} · {relativeTime(offer.receivedAt)}</T>
            </View>
          </View>
          <VerdictPill verdict={evaluation.verdict} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <T v="title">{offer.fare === null ? '₹ —' : formatRupees(offer.fare)}</T>
          <View style={{ alignItems: 'flex-end' }}>
            <T v="numSm" color={p.netEarnings !== null && p.netEarnings < 0 ? 'error' : 'text'}>{p.netEarnings === null ? 'net —' : `net ≈${formatRupees(p.netEarnings)}`}</T>
            <T v="caption" color="muted">{formatPerKm(p.perKm)} · {formatPerHour(p.perHour)}</T>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <T v="small" color="muted">Pickup {formatKm(offer.pickupDistanceKm)}</T>
          <T v="small" color="muted">Trip {formatKm(offer.tripDistanceKm)}</T>
          <T v="small" color="muted">{formatMinutes(p.totalMin)}{p.durationEstimated ? '*' : ''}</T>
        </View>
        {offer.withdrawnAt ? <T v="caption" color="warn">Withdrawn by the platform</T> : stale ? <T v="caption" color="dim">Likely expired</T> : null}
        {offer.driverAction ? <T v="caption" color="accent">You {offer.driverAction === 'accepted' ? 'accepted' : 'skipped'} this offer</T> : null}
      </View>
    </PressableScale>
  );
}
