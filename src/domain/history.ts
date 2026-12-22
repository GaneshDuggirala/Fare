import { rideKm, rideNet, rideGross, rideMinutes } from './analytics';
import { PlatformId, RideRecord, RideStatus } from './types';

export interface HistoryFilter {
  query: string;
  platforms: PlatformId[];
  statuses: RideStatus[];
  from: number | null;
  to: number | null;
  minFare: number | null;
  maxFare: number | null;
  minKm: number | null;
  maxKm: number | null;
  profitability: 'any' | 'profitable' | 'loss' | 'high';
}

export const EMPTY_HISTORY_FILTER: HistoryFilter = {
  query: '',
  platforms: [],
  statuses: [],
  from: null,
  to: null,
  minFare: null,
  maxFare: null,
  minKm: null,
  maxKm: null,
  profitability: 'any',
};

/** "High" profitability = net per km at or above this. */
export const HIGH_NET_PER_KM = 10;

export function activeFilterCount(f: HistoryFilter): number {
  let n = 0;
  if (f.platforms.length) n++;
  if (f.statuses.length) n++;
  if (f.from !== null || f.to !== null) n++;
  if (f.minFare !== null || f.maxFare !== null) n++;
  if (f.minKm !== null || f.maxKm !== null) n++;
  if (f.profitability !== 'any') n++;
  return n;
}

export function matchesQuery(r: RideRecord, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) {
    return true;
  }
  const hay = [r.pickupLocation, r.destination, r.rideType, r.note, r.platform, r.status]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return needle.split(/\s+/).every(w => hay.includes(w));
}

export function filterRides(rides: RideRecord[], f: HistoryFilter): RideRecord[] {
  return rides
    .filter(r => {
      if (f.platforms.length && !f.platforms.includes(r.platform)) return false;
      if (f.statuses.length && !f.statuses.includes(r.status)) return false;
      if (f.from !== null && r.at < f.from) return false;
      if (f.to !== null && r.at >= f.to) return false;
      const fare = rideGross(r);
      if (f.minFare !== null && fare < f.minFare) return false;
      if (f.maxFare !== null && fare > f.maxFare) return false;
      const km = rideKm(r);
      if (f.minKm !== null && km < f.minKm) return false;
      if (f.maxKm !== null && km > f.maxKm) return false;
      if (f.profitability !== 'any') {
        const net = rideNet(r);
        const perKm = km > 0 ? net / km : 0;
        if (f.profitability === 'profitable' && net <= 0) return false;
        if (f.profitability === 'loss' && net > 0) return false;
        if (f.profitability === 'high' && perKm < HIGH_NET_PER_KM) return false;
      }
      return matchesQuery(r, f.query);
    })
    .sort((a, b) => b.at - a.at);
}

export interface HistoryGroup {
  key: string;
  title: number;
  rides: RideRecord[];
  total: number;
}

export function groupByDay(rides: RideRecord[]): HistoryGroup[] {
  const map = new Map<string, HistoryGroup>();
  rides.forEach(r => {
    const d = new Date(r.at);
    d.setHours(0, 0, 0, 0);
    const key = String(d.getTime());
    let g = map.get(key);
    if (!g) {
      g = { key, title: d.getTime(), rides: [], total: 0 };
      map.set(key, g);
    }
    g.rides.push(r);
    if (r.status === 'completed') {
      g.total += rideGross(r);
    }
  });
  return Array.from(map.values()).sort((a, b) => b.title - a.title);
}

export function rideNetPerKm(r: RideRecord): number | null {
  const km = rideKm(r);
  return km > 0 ? rideNet(r) / km : null;
}

export function ridePerHour(r: RideRecord): number | null {
  const m = rideMinutes(r);
  return m > 0 ? rideGross(r) / (m / 60) : null;
}
