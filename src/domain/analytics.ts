import { addDays, dayLabel, startOfDay, startOfMonth, startOfWeek } from './format';
import { EarningsSummary, Expense, PlatformId, RideRecord } from './types';

export type Period = 'day' | 'week' | 'month';

/** Earnings a ride contributed: the reconciled actual figure wins over the estimate. */
export function rideGross(r: RideRecord): number {
  return (r.actualEarnings ?? r.fare) + (r.tip || 0);
}
export function rideKm(r: RideRecord): number {
  return r.actualKm ?? (r.tripKm ?? 0) + (r.pickupKm ?? 0);
}
export function rideMinutes(r: RideRecord): number {
  return r.actualMin ?? r.durationMin ?? 0;
}
/** Deduction is already inside an actual (reconciled) payout, so it is only subtracted for estimates. */
export function rideDeduction(r: RideRecord): number {
  return r.actualEarnings !== null ? 0 : r.platformDeduction;
}
export function rideVehicleCost(r: RideRecord): number {
  return r.fuelCost + r.maintenance;
}
export function rideNet(r: RideRecord): number {
  return rideGross(r) - rideDeduction(r) - rideVehicleCost(r);
}

export function isEarning(r: RideRecord): boolean {
  return r.status === 'completed';
}

export const EMPTY_SUMMARY: EarningsSummary = {
  rides: 0,
  gross: 0,
  tips: 0,
  deductions: 0,
  vehicleCost: 0,
  loggedExpenses: 0,
  net: 0,
  km: 0,
  minutes: 0,
  avgFare: 0,
  perKm: 0,
  perHour: 0,
};

export function summarize(
  rides: RideRecord[],
  expenses: Expense[],
  expenseMode: 'estimated' | 'logged' = 'estimated',
): EarningsSummary {
  const done = rides.filter(isEarning);
  let gross = 0;
  let tips = 0;
  let deductions = 0;
  let vehicleCost = 0;
  let km = 0;
  let minutes = 0;
  done.forEach(r => {
    gross += rideGross(r);
    tips += r.tip || 0;
    deductions += rideDeduction(r);
    vehicleCost += rideVehicleCost(r);
    km += rideKm(r);
    minutes += rideMinutes(r);
  });
  const loggedExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const cost = expenseMode === 'logged' ? loggedExpenses : vehicleCost;
  const net = gross - deductions - cost;
  return {
    rides: done.length,
    gross,
    tips,
    deductions,
    vehicleCost,
    loggedExpenses,
    net,
    km,
    minutes,
    avgFare: done.length ? gross / done.length : 0,
    perKm: km > 0 ? gross / km : 0,
    perHour: minutes > 0 ? gross / (minutes / 60) : 0,
  };
}

export function periodRange(
  period: Period,
  now: number,
  weekStartsOn: 0 | 1 = 1,
): { from: number; to: number } {
  if (period === 'day') {
    const from = startOfDay(now);
    return { from, to: addDays(from, 1) };
  }
  if (period === 'week') {
    const from = startOfWeek(now, weekStartsOn);
    return { from, to: addDays(from, 7) };
  }
  const from = startOfMonth(now);
  const d = new Date(from);
  d.setMonth(d.getMonth() + 1);
  return { from, to: d.getTime() };
}

export function inRange<T extends { at: number }>(items: T[], from: number, to: number): T[] {
  return items.filter(i => i.at >= from && i.at < to);
}

export interface SeriesPoint {
  label: string;
  from: number;
  gross: number;
  net: number;
  rides: number;
}

/** Bars for a period: day -> last 7 days, week -> 7 days of the week, month -> weeks of the month. */
export function buildSeries(
  rides: RideRecord[],
  expenses: Expense[],
  period: Period,
  now: number,
  weekStartsOn: 0 | 1 = 1,
  expenseMode: 'estimated' | 'logged' = 'estimated',
): SeriesPoint[] {
  const buckets: { label: string; from: number; to: number }[] = [];
  if (period === 'day' || period === 'week') {
    const start =
      period === 'day' ? addDays(startOfDay(now), -6) : startOfWeek(now, weekStartsOn);
    for (let i = 0; i < 7; i++) {
      const from = addDays(start, i);
      buckets.push({ label: dayLabel(from).slice(0, 1), from, to: addDays(from, 1) });
    }
  } else {
    const { from, to } = periodRange('month', now, weekStartsOn);
    let cursor = from;
    let n = 1;
    while (cursor < to) {
      const next = Math.min(addDays(cursor, 7), to);
      buckets.push({ label: `W${n}`, from: cursor, to: next });
      cursor = next;
      n += 1;
    }
  }
  return buckets.map(b => {
    const s = summarize(inRange(rides, b.from, b.to), inRange(expenses, b.from, b.to), expenseMode);
    return { label: b.label, from: b.from, gross: s.gross, net: s.net, rides: s.rides };
  });
}

export interface PlatformStat {
  platform: PlatformId;
  summary: EarningsSummary;
  share: number;
}

export function platformBreakdown(
  rides: RideRecord[],
  expenseMode: 'estimated' | 'logged' = 'estimated',
): PlatformStat[] {
  const ids: PlatformId[] = ['rapido', 'uber', 'ola'];
  const per = ids.map(id => ({
    platform: id,
    summary: summarize(
      rides.filter(r => r.platform === id),
      [],
      expenseMode === 'logged' ? 'estimated' : expenseMode,
    ),
  }));
  const total = per.reduce((s, p) => s + p.summary.gross, 0);
  return per.map(p => ({ ...p, share: total > 0 ? p.summary.gross / total : 0 }));
}

export function targetProgress(earned: number, target: number): number {
  if (target <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, earned / target));
}

export interface ExpenseSlice {
  key: string;
  label: string;
  amount: number;
}

/** Income vs expense breakdown for a set of rides/expenses. */
export function expenseBreakdown(rides: RideRecord[], expenses: Expense[]): ExpenseSlice[] {
  const done = rides.filter(isEarning);
  const fuel = done.reduce((s, r) => s + r.fuelCost, 0);
  const maint = done.reduce((s, r) => s + r.maintenance, 0);
  const ded = done.reduce((s, r) => s + rideDeduction(r), 0);
  const logged: Record<string, number> = {};
  expenses.forEach(e => {
    logged[e.category] = (logged[e.category] ?? 0) + e.amount;
  });
  return [
    { key: 'fuel', label: 'Fuel (estimated)', amount: fuel },
    { key: 'maintenance', label: 'Maintenance (estimated)', amount: maint },
    { key: 'deductions', label: 'Platform deductions (estimated)', amount: ded },
    ...Object.keys(logged).map(k => ({ key: `logged-${k}`, label: `Logged · ${k}`, amount: logged[k] })),
  ].filter(s => s.amount > 0);
}
