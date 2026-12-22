import {
  AppPreferences,
  Driver,
  FilterSettings,
  NotificationPreference,
  PlatformConnection,
  PlatformId,
  Vehicle,
  VehicleType,
  FuelType,
} from './types';

export const SCHEMA_VERSION = 1;

export const DEFAULT_DRIVER: Driver = {
  name: '',
  city: '',
  dailyTarget: 1500,
  weeklyTarget: null,
};

export const DEFAULT_VEHICLE: Vehicle = {
  type: 'bike',
  fuelType: 'petrol',
  mileage: 40,
  fuelPrice: 100,
  maintenancePerKm: 0.6,
};

/** Reasonable starting points per vehicle type. The driver is asked to confirm them. */
export const VEHICLE_PRESETS: Record<
  VehicleType,
  { label: string; fuelType: FuelType; mileage: number; maintenancePerKm: number }
> = {
  bike: { label: 'Bike', fuelType: 'petrol', mileage: 40, maintenancePerKm: 0.6 },
  auto: { label: 'Auto', fuelType: 'cng', mileage: 28, maintenancePerKm: 0.9 },
  car: { label: 'Car', fuelType: 'petrol', mileage: 15, maintenancePerKm: 1.5 },
  'ev-bike': { label: 'EV Bike', fuelType: 'electric', mileage: 25, maintenancePerKm: 0.3 },
  'ev-car': { label: 'EV Car', fuelType: 'electric', mileage: 6, maintenancePerKm: 0.8 },
};

export const FUEL_LABEL: Record<FuelType, { label: string; unit: string; priceUnit: string }> = {
  petrol: { label: 'Petrol', unit: 'km/l', priceUnit: '₹/l' },
  diesel: { label: 'Diesel', unit: 'km/l', priceUnit: '₹/l' },
  cng: { label: 'CNG', unit: 'km/kg', priceUnit: '₹/kg' },
  electric: { label: 'Electric', unit: 'km/kWh', priceUnit: '₹/kWh' },
};

export const DEFAULT_FILTERS: FilterSettings = {
  global: {
    minFare: 80,
    minPerKm: 12,
    minPerHour: 200,
    maxPickupKm: 3,
    maxPickupMin: null,
    minNetProfit: null,
  },
  strictness: {
    minFare: 'must',
    minPerKm: 'prefer',
    minPerHour: 'prefer',
    maxPickupKm: 'must',
    maxPickupMin: 'prefer',
    minNetProfit: 'must',
  },
  platformOverrides: { rapido: {}, uber: {}, ola: {} },
  perKmBasis: 'total',
  earningsBasis: 'gross',
  assumedSpeedKmph: 22,
  customRules: [],
};

export const DEFAULT_PLATFORMS: Record<PlatformId, PlatformConnection> = {
  rapido: { id: 'rapido', enabled: true, commissionPct: null },
  uber: { id: 'uber', enabled: true, commissionPct: null },
  ola: { id: 'ola', enabled: true, commissionPct: null },
};

export const DEFAULT_NOTIFICATIONS: NotificationPreference = {
  offerAlerts: true,
  qualifyingAlerts: true,
  belowThresholdAlerts: false,
  dailyTargetAlerts: true,
  integrationAlerts: true,
  mutedUntil: null,
};

export const DEFAULT_PREFS: AppPreferences = {
  onDuty: true,
  theme: 'dark',
  haptics: true,
  reduceMotion: false,
  detectionLab: false,
  screenReading: false,
  autoAccept: { rapido: false, uber: false, ola: false },
  autoAcceptMinFare: { rapido: 30, uber: 100, ola: 100 },
  expenseMode: 'estimated',
  weekStartsOn: 1,
};

export interface PlatformMeta {
  id: PlatformId;
  name: string;
  /** Driver-app label as shown on the Play Store. */
  appName: string;
  /** Android package names we listen to. Verified from public store listings, see docs/DETECTION.md. */
  packages: string[];
  /** Short geometric monogram (we deliberately do not ship third-party logos). */
  mark: 'square' | 'ring' | 'half';
  color: string;
  integration: string;
  features: string[];
  limits: string[];
}

export const PLATFORMS: Record<PlatformId, PlatformMeta> = {
  rapido: {
    id: 'rapido',
    name: 'Rapido',
    appName: 'Rapido Captain',
    packages: ['com.rapido.rider'],
    mark: 'square',
    color: '#F6C026',
    integration: 'Notification listener + optional screen reader (and opt-in auto-accept)',
    features: [
      'Reads ride-request notifications',
      'Optionally reads the on-screen offer card ',
      'Scores every offer against your rules',
      'You accept inside Rapido, or let RidePilot tap Accept when the fare is high enough (opt-in)',
    ],
    limits: [
      'No public Rapido driver API exists, so detection relies on what the app exposes.',
      'Offer cards drawn as images or hidden from accessibility cannot be read.',
    ],
  },
  uber: {
    id: 'uber',
    name: 'Uber',
    appName: 'Uber Driver',
    packages: ['com.ubercab.driver'],
    mark: 'ring',
    color: '#F2F2EE',
    integration: 'Notification listener + optional screen reader (and opt-in auto-accept)',
    features: [
      'Reads trip-request notifications',
      'Optionally reads the on-screen trip request ',
      'Pickup distance and ETA aware',
      'You accept inside Uber, or let RidePilot tap Accept when the fare is high enough (opt-in)',
    ],
    limits: [
      "Uber's driver API is not available for this use, so detection is best-effort.",
      'Pooled / batched requests may expose only one trip at a time.',
    ],
  },
  ola: {
    id: 'ola',
    name: 'Ola',
    appName: 'Ola Driver',
    packages: ['com.olacabs.oladriver'],
    mark: 'half',
    color: '#9BD35A',
    integration: 'Notification listener + optional screen reader (and opt-in auto-accept)',
    features: [
      'Reads ride-request notifications',
      'Optionally reads the on-screen request ',
      'Scores every offer against your rules',
      'You accept inside Ola, or let RidePilot tap Accept when the fare is high enough (opt-in)',
    ],
    limits: [
      'No public Ola driver API exists, so detection is best-effort.',
      'Layout changes in new app versions can reduce accuracy until the parser is updated.',
    ],
  },
};

export function platformName(id: PlatformId): string {
  return PLATFORMS[id].name;
}
