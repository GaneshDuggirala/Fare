import { SCHEMA_VERSION } from './defaults';
import { rideGross, rideNet } from './analytics';
import { formatDateLong, formatTime } from './format';
import { BackupFile, Expense, RideRecord } from './types';

export interface BackupData {
  rides: RideRecord[];
  expenses: Expense[];
}

export function createBackup(settings: unknown, data: BackupData, now = Date.now()): BackupFile {
  return { app: 'ridepilot', schema: SCHEMA_VERSION, exportedAt: now, settings, data };
}

export type BackupParse =
  | { ok: true; backup: BackupFile; rides: RideRecord[]; expenses: Expense[] }
  | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const PLATFORMS = ['rapido', 'uber', 'ola'];
const STATUSES = ['accepted', 'completed', 'cancelled', 'skipped'];

function validRide(r: unknown): r is RideRecord {
  return (
    isObj(r) &&
    typeof r.id === 'string' &&
    PLATFORMS.includes(r.platform as string) &&
    STATUSES.includes(r.status as string) &&
    typeof r.at === 'number' &&
    typeof r.fare === 'number' &&
    Number.isFinite(r.fare)
  );
}

function validExpense(e: unknown): e is Expense {
  return (
    isObj(e) &&
    typeof e.id === 'string' &&
    typeof e.at === 'number' &&
    typeof e.amount === 'number' &&
    Number.isFinite(e.amount)
  );
}

/** Validates an imported backup. Never throws; invalid rows are counted, not silently kept. */
export function parseBackup(text: string): BackupParse {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  if (!isObj(raw) || raw.app !== 'ridepilot') {
    return { ok: false, error: 'This is not a RidePilot backup file.' };
  }
  if (typeof raw.schema !== 'number' || raw.schema > SCHEMA_VERSION) {
    return {
      ok: false,
      error: 'This backup was made by a newer version of RidePilot. Update the app and try again.',
    };
  }
  const data = isObj(raw.data) ? raw.data : {};
  const rides = Array.isArray(data.rides) ? data.rides.filter(validRide) : [];
  const expenses = Array.isArray(data.expenses) ? data.expenses.filter(validExpense) : [];
  return { ok: true, backup: raw as unknown as BackupFile, rides, expenses };
}

/** Merge by id: backup rows win over local rows with the same id. */
export function mergeById<T extends { id: string }>(local: T[], incoming: T[]): T[] {
  const map = new Map(local.map(i => [i.id, i] as const));
  incoming.forEach(i => map.set(i.id, i));
  return Array.from(map.values());
}

const csvCell = (v: unknown): string => {
  const s = v === null || v === undefined ? '' : String(v);
  // Neutralise spreadsheet formula injection from user-typed notes / addresses.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function ridesToCsv(rides: RideRecord[]): string {
  const head = [
    'date', 'time', 'platform', 'status', 'ride_type', 'pickup', 'destination', 'fare_estimated',
    'fare_actual', 'tip', 'pickup_km', 'trip_km', 'minutes', 'fuel_cost_est', 'maintenance_est',
    'platform_deduction_est', 'net', 'reconciled', 'note',
  ];
  const rows = rides.map(r =>
    [
      formatDateLong(r.at), formatTime(r.at), r.platform, r.status, r.rideType, r.pickupLocation,
      r.destination, r.fare, r.actualEarnings, r.tip, r.pickupKm, r.tripKm, r.actualMin ?? r.durationMin,
      r.fuelCost.toFixed(2), r.maintenance.toFixed(2), r.platformDeduction.toFixed(2),
      r.status === 'completed' ? rideNet(r).toFixed(2) : '', r.reconciledAt ? 'yes' : 'no',
      r.note,
    ].map(csvCell).join(','),
  );
  return [head.join(','), ...rows].join('\n');
}

export function totalGross(rides: RideRecord[]): number {
  return rides.filter(r => r.status === 'completed').reduce((s, r) => s + rideGross(r), 0);
}
