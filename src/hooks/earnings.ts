import { useMemo } from 'react';
import { buildSeries, inRange, Period, periodRange, platformBreakdown, summarize, expenseBreakdown } from '../domain/analytics';
import { useData } from '../state/dataStore';
import { useSettings } from '../state/settingsStore';

export function useEarnings(period: Period, now: number = Date.now()) {
  const rides = useData(s => s.rides);
  const expenses = useData(s => s.expenses);
  const mode = useSettings(s => s.prefs.expenseMode);
  const weekStartsOn = useSettings(s => s.prefs.weekStartsOn);
  const minute = Math.floor(now / 60000);
  return useMemo(() => {
    const { from, to } = periodRange(period, minute * 60000, weekStartsOn);
    const r = inRange(rides, from, to);
    const e = inRange(expenses, from, to);
    return {
      from,
      to,
      rides: r,
      summary: summarize(r, e, mode),
      series: buildSeries(rides, expenses, period, minute * 60000, weekStartsOn, mode),
      platforms: platformBreakdown(r, mode),
      breakdown: expenseBreakdown(r, e),
    };
  }, [rides, expenses, mode, weekStartsOn, period, minute]);
}
