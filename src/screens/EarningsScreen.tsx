import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AnimatedNumber, BarChart, Button, EmptyState, Grid, KV, LineChart, Metric, PlatformMark, ProgressBar, Screen, Section, Segmented, StackBar, T, useTheme, SkeletonList } from '../design';
import { Period, targetProgress } from '../domain/analytics';
import { PLATFORMS } from '../domain/defaults';
import { formatDate, formatNumber, formatPerHour, formatPerKm, formatRupees } from '../domain/format';
import { useEarnings } from '../hooks/earnings';
import { RootStackParamList } from '../navigation/types';
import { useData } from '../state/dataStore';
import { useSettings } from '../state/settingsStore';
import { useUi } from '../state/uiStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const PERIOD_LABEL: Record<Period, string> = { day: 'Today', week: 'This week', month: 'This month' };

export function EarningsScreen() {
  const nav = useNavigation<Nav>();
  const { c } = useTheme();
  const [period, setPeriod] = useState<Period>('day');
  const e = useEarnings(period);
  const target = useSettings(s => s.driver.dailyTarget);
  const weekly = useSettings(s => s.driver.weeklyTarget);
  const mode = useSettings(s => s.prefs.expenseMode);
  const ready = useUi(s => s.ready);
  const expenses = useData(s => s.expenses);
  const del = useData(s => s.deleteExpense);
  const s = e.summary;
  const periodTarget = period === 'day' ? target : period === 'week' ? weekly ?? target * 7 : target * 30;
  const progress = targetProgress(s.net, periodTarget);
  let run = 0;
  const cumulative = e.series.map(p => (run += Math.max(0, p.net)));
  const bars = e.series.map(p => ({ label: p.label, value: Math.max(0, p.net), highlight: p.from <= Date.now() && Date.now() < p.from + (period === 'month' ? 7 : 1) * 86400000 }));
  const colors: Record<string, string> = { rapido: PLATFORMS.rapido.color, uber: PLATFORMS.uber.color, ola: PLATFORMS.ola.color };
  const recentExpenses = expenses.slice(0, 5);

  return (
    <Screen tabScreen testID="screen-earnings" kicker="Analytics" title="Earnings" right={<Button testID="earnings-add-ride" label="Add ride" small full={false} variant="ghost" icon="plus" onPress={() => nav.navigate('AddRide')} />}>
      <Segmented testID="earnings-period" value={period} onChange={setPeriod} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
      {!ready ? (
        <SkeletonList />
      ) : (
        <>
          <View style={{ marginTop: 24, gap: 4 }}>
            <T v="label" color="muted">{PERIOD_LABEL[period]} · net</T>
            <AnimatedNumber value={s.net} variant="display" />
            <T v="small" color="muted">Gross {formatRupees(s.gross)} · {s.rides} {s.rides === 1 ? 'ride' : 'rides'}</T>
          </View>

          <Section index="01" title="Target">
            <ProgressBar value={progress} height={8} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
              <T v="small" color="muted">{formatRupees(Math.max(0, s.net))} earned</T>
              <T v="small" color="muted">Goal {formatRupees(periodTarget)} · {Math.round(progress * 100)}%</T>
            </View>
            {progress >= 1 ? <T v="bodyStrong" color="success" style={{ marginTop: 8 }}>Target reached.</T> : <T v="small" color="muted" style={{ marginTop: 8 }}>{formatRupees(Math.max(0, periodTarget - s.net))} to go.</T>}
          </Section>

          <Section index="02" title="Trend">
            {s.rides === 0 ? (
              <EmptyState icon="earnings" title="No completed rides yet" body="Completed rides appear here. Add one manually, or save an accepted offer as completed." action={<Button label="Add a ride" icon="plus" variant="ghost" onPress={() => nav.navigate('AddRide')} />} />
            ) : (
              <>
                <BarChart testID="earnings-bars" data={bars} />
                <T v="label" color="muted" style={{ marginTop: 20, marginBottom: 8 }}>Cumulative</T>
                <LineChart testID="earnings-line" points={cumulative} />
              </>
            )}
          </Section>

          <Section index="03" title="Averages">
            <Grid>
              <Metric label="Avg fare" value={formatRupees(s.avgFare)} />
              <Metric label="Per km" value={formatPerKm(s.perKm)} />
              <Metric label="Per hour" value={formatPerHour(s.perHour)} />
              <Metric label="Distance" value={`${formatNumber(s.km, 0)} km`} />
            </Grid>
          </Section>

          <Section index="04" title="Platforms">
            <StackBar parts={e.platforms.map(p => ({ key: p.platform, value: p.summary.gross, color: colors[p.platform] }))} />
            <View style={{ marginTop: 8 }}>
              {e.platforms.map(p => (
                <View key={p.platform} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.line }}>
                  <PlatformMark id={p.platform} size={24} />
                  <View style={{ flex: 1 }}>
                    <T v="bodyStrong">{PLATFORMS[p.platform].name}</T>
                    <T v="caption" color="muted">{p.summary.rides} rides · {formatPerKm(p.summary.perKm)} · {formatPerHour(p.summary.perHour)}</T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T v="numSm">{formatRupees(p.summary.net)}</T>
                    <T v="caption" color="dim">{Math.round(p.share * 100)}%</T>
                  </View>
                </View>
              ))}
            </View>
          </Section>

          <Section index="05" title={`Income & expenses · ${mode === 'logged' ? 'logged' : 'estimated'}`}>
            <KV k="Gross income" v={formatRupees(s.gross)} strong />
            {s.tips > 0 ? <KV k="of which tips" v={formatRupees(s.tips)} /> : null}
            {e.breakdown.length === 0 ? <T v="small" color="muted" style={{ paddingVertical: 12 }}>No costs recorded for this period.</T> : e.breakdown.map(b => <KV key={b.key} k={b.label} v={`− ${formatRupees(b.amount)}`} />)}
            <KV k="Net earnings" v={formatRupees(s.net)} strong color={s.net < 0 ? 'error' : 'text'} />
            <T v="caption" color="dim" style={{ marginTop: 8 }}>Vehicle costs are estimates from your mileage, fuel price and maintenance allowance. Switch to logged expenses in App settings.</T>
            <View style={{ marginTop: 12 }}>
              <Button testID="earnings-add-expense" label="Log an expense" icon="plus" variant="ghost" onPress={() => nav.navigate('AddExpense')} />
            </View>
            {recentExpenses.length > 0 ? (
              <View style={{ marginTop: 12 }}>
                <T v="label" color="muted" style={{ marginBottom: 4 }}>Recent logged expenses</T>
                {recentExpenses.map(x => (
                  <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.line }}>
                    <View style={{ flex: 1 }}>
                      <T v="bodyStrong">{x.category}</T>
                      <T v="caption" color="muted">{formatDate(x.at)}{x.note ? ` · ${x.note}` : ''}</T>
                    </View>
                    <T v="numSm">{formatRupees(x.amount)}</T>
                    <Button label="Delete" small variant="ghost" full={false} onPress={() => del(x.id)} />
                  </View>
                ))}
              </View>
            ) : null}
          </Section>
        </>
      )}
    </Screen>
  );
}
