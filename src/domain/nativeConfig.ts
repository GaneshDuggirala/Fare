import { buildRules } from './rules';
import {
  AppPreferences,
  FareRule,
  FilterSettings,
  NotificationPreference,
  PlatformConnection,
  PlatformId,
  PLATFORM_IDS,
  Vehicle,
} from './types';

/**
 * The flat, self-contained configuration the Kotlin side evaluates offers with while the
 * JavaScript runtime is not running. JS is the only writer; native only reads.
 */
export interface NativeConfig {
  version: 1;
  calc: {
    mileage: number;
    fuelPrice: number;
    maintenancePerKm: number;
    assumedSpeedKmph: number;
    perKmBasis: 'total' | 'trip';
    earningsBasis: 'gross' | 'net';
    commissionPct: Record<PlatformId, number | null>;
  };
  platforms: Record<PlatformId, { enabled: boolean; rules: FareRule[] }>;
  alerts: {
    offerAlerts: boolean;
    qualifyingAlerts: boolean;
    belowThresholdAlerts: boolean;
    mutedUntil: number | null;
  };
  prefs: {
    screenReading: boolean;
    detectionLab: boolean;
    haptics: boolean;
    autoAccept: Record<PlatformId, boolean>;
    autoAcceptMinFare: Record<PlatformId, number>;
  };
}

export interface ConfigInput {
  vehicle: Vehicle;
  filters: FilterSettings;
  platforms: Record<PlatformId, PlatformConnection>;
  notifications: NotificationPreference;
  prefs: AppPreferences;
}

export function compileNativeConfig(i: ConfigInput): NativeConfig {
  const platforms = {} as NativeConfig['platforms'];
  const commissionPct = {} as NativeConfig['calc']['commissionPct'];
  PLATFORM_IDS.forEach(id => {
    platforms[id] = { enabled: i.platforms[id].enabled && i.prefs.onDuty, rules: buildRules(i.filters, id) };
    commissionPct[id] = i.platforms[id].commissionPct;
  });
  const autoOn = (id: PlatformId) => !!i.prefs.autoAccept?.[id] && i.prefs.screenReading && platforms[id].enabled;
  return {
    version: 1,
    calc: {
      mileage: i.vehicle.mileage,
      fuelPrice: i.vehicle.fuelPrice,
      maintenancePerKm: i.vehicle.maintenancePerKm,
      assumedSpeedKmph: i.filters.assumedSpeedKmph,
      perKmBasis: i.filters.perKmBasis,
      earningsBasis: i.filters.earningsBasis,
      commissionPct,
    },
    platforms,
    alerts: {
      offerAlerts: i.notifications.offerAlerts,
      qualifyingAlerts: i.notifications.qualifyingAlerts,
      belowThresholdAlerts: i.notifications.belowThresholdAlerts,
      mutedUntil: i.notifications.mutedUntil,
    },
    prefs: {
      screenReading: i.prefs.screenReading,
      detectionLab: i.prefs.detectionLab,
      haptics: i.prefs.haptics,
      // Only effective while screen reading is on and the platform is enabled and on duty.
      autoAcceptMinFare: {
        rapido: i.prefs.autoAcceptMinFare?.rapido ?? 0,
        uber: i.prefs.autoAcceptMinFare?.uber ?? 0,
        ola: i.prefs.autoAcceptMinFare?.ola ?? 0,
      },
      autoAccept: {
        rapido: autoOn('rapido'),
        uber: autoOn('uber'),
        ola: autoOn('ola'),
      },
    },
  };
}
