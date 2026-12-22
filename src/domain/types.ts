/**
 * RidePilot core domain model. Everything in here is plain data (no React, no native),
 * so it can be unit-tested and shared with the Kotlin side through JSON fixtures.
 */

export type PlatformId = 'rapido' | 'uber' | 'ola';
export const PLATFORM_IDS: PlatformId[] = ['rapido', 'uber', 'ola'];

export type Verdict = 'ACCEPTABLE' | 'REVIEW' | 'REJECT';

export type OfferSource = 'notification' | 'accessibility' | 'manual' | 'mock';

/** Normalised ride offer. All three platforms are mapped into this one shape. */
export interface RideOffer {
  id: string;
  platform: PlatformId;
  /** epoch ms when the offer was first detected */
  receivedAt: number;
  source: OfferSource;
  /** Gross fare in INR. null when the platform did not expose it. */
  fare: number | null;
  pickupLocation: string | null;
  destination: string | null;
  pickupDistanceKm: number | null;
  /** Minutes to reach the pickup, when the platform shows it. */
  pickupEtaMin: number | null;
  tripDistanceKm: number | null;
  tripDurationMin: number | null;
  /** e.g. "Bike", "Auto", "UberX", "Prime Sedan" */
  rideType: string | null;
  /** 0..1 – how many of the key fields were extracted. */
  confidence: number;
  /** Set when the platform withdrew / the notification was removed. */
  withdrawnAt?: number | null;
  /** What the driver told us they did in the original app. */
  driverAction?: 'accepted' | 'skipped' | null;
  /** RidePilot tapped Accept in the driver app because the offer met the driver's rules. */
  autoAccepted?: boolean;
  /** Raw text kept only when the driver enabled Detection Lab. */
  rawText?: string | null;
}

export type FuelType = 'petrol' | 'diesel' | 'cng' | 'electric';
export type VehicleType = 'bike' | 'auto' | 'car' | 'ev-bike' | 'ev-car';

export interface Vehicle {
  type: VehicleType;
  fuelType: FuelType;
  /** km per litre (or km per kg for CNG, km per kWh for electric). */
  mileage: number;
  /** INR per litre / kg / kWh. */
  fuelPrice: number;
  /** INR per km: tyres, service, wear. */
  maintenancePerKm: number;
}

export interface Driver {
  name: string;
  city: string;
  dailyTarget: number;
  weeklyTarget: number | null;
}

export type ConnectionState =
  | 'not_installed'
  | 'not_connected'
  | 'listening'
  | 'degraded';

export interface PlatformConnection {
  id: PlatformId;
  enabled: boolean;
  /** Platform commission / deduction the driver told us about (percent). null = unknown. */
  commissionPct: number | null;
}

export type Metric =
  | 'fare'
  | 'perKm'
  | 'perHour'
  | 'netProfit'
  | 'pickupKm'
  | 'pickupMin'
  | 'tripKm'
  | 'tripMin'
  | 'totalKm';

export type Operator = '>=' | '>' | '<=' | '<';
export type Strictness = 'must' | 'prefer';

export interface FareRule {
  id: string;
  label: string;
  metric: Metric;
  op: Operator;
  value: number;
  strictness: Strictness;
}

export interface CustomRule extends FareRule {
  enabled: boolean;
  /** 'any' applies on every platform. */
  platform: PlatformId | 'any';
}

export interface Thresholds {
  minFare: number | null;
  minPerKm: number | null;
  minPerHour: number | null;
  maxPickupKm: number | null;
  maxPickupMin: number | null;
  minNetProfit: number | null;
}
export type ThresholdKey = keyof Thresholds;

export interface FilterSettings {
  global: Thresholds;
  strictness: Record<ThresholdKey, Strictness>;
  /** Per-platform overrides. A key that is present (even null) replaces the global value. */
  platformOverrides: Record<PlatformId, Partial<Thresholds>>;
  /** Which distance the per-km rule uses. */
  perKmBasis: 'total' | 'trip';
  /** Whether per-km / per-hour rules compare gross or net earnings. */
  earningsBasis: 'gross' | 'net';
  /** Used to estimate pickup/trip minutes when the platform does not show them. */
  assumedSpeedKmph: number;
  customRules: CustomRule[];
}

export interface MetricValue {
  value: number | null;
  /** true when derived from an assumption (e.g. speed) rather than platform data */
  estimated: boolean;
}

export interface Profitability {
  grossFare: number | null;
  pickupKm: number | null;
  tripKm: number | null;
  /** pickup + trip distance */
  totalKm: number | null;
  totalMin: number | null;
  durationEstimated: boolean;
  fuelCost: number | null;
  maintenance: number | null;
  /** Platform deduction estimated from the user-entered commission %. Never an actual deduction. */
  platformDeduction: number | null;
  /** fuel + maintenance */
  vehicleCost: number | null;
  netEarnings: number | null;
  perKm: number | null;
  perHour: number | null;
  netPerKm: number | null;
  netPerHour: number | null;
}

export interface RuleResult {
  ruleId: string;
  label: string;
  metric: Metric;
  op: Operator;
  threshold: number;
  strictness: Strictness;
  actual: number | null;
  estimated: boolean;
  outcome: 'pass' | 'fail' | 'unknown';
  /** Human-readable sentence explaining the outcome. */
  message: string;
}

export interface Evaluation {
  verdict: Verdict;
  results: RuleResult[];
  profitability: Profitability;
  /** One-line summary shown in notifications. */
  headline: string;
}

export type RideStatus = 'accepted' | 'completed' | 'cancelled' | 'skipped';

export interface RideRecord {
  id: string;
  platform: PlatformId;
  status: RideStatus;
  /** epoch ms – when the ride happened (or when the offer was seen for skipped ones) */
  at: number;
  offerId: string | null;
  manual: boolean;
  rideType: string | null;
  pickupLocation: string | null;
  destination: string | null;
  /** Estimated values from the offer / manual entry. */
  fare: number;
  pickupKm: number | null;
  tripKm: number | null;
  durationMin: number | null;
  /** Evaluation verdict at the time, if it came from an offer. */
  verdict: Verdict | null;
  /** Snapshot so history stays stable when the driver later changes vehicle settings. */
  fuelCost: number;
  maintenance: number;
  platformDeduction: number;
  /** Reconciliation – what the platform actually paid. */
  actualEarnings: number | null;
  actualKm: number | null;
  actualMin: number | null;
  reconciledAt: number | null;
  tip: number;
  note: string;
}

export type ExpenseCategory = 'fuel' | 'maintenance' | 'toll' | 'parking' | 'other';

export interface Expense {
  id: string;
  at: number;
  category: ExpenseCategory;
  amount: number;
  note: string;
}

export interface NotificationPreference {
  offerAlerts: boolean;
  qualifyingAlerts: boolean;
  belowThresholdAlerts: boolean;
  dailyTargetAlerts: boolean;
  integrationAlerts: boolean;
  /** Quiet mode: still store offers, but no alert. */
  mutedUntil: number | null;
}

export interface AppPreferences {
  /** Master switch: off duty = RidePilot ignores every platform. */
  onDuty: boolean;
  theme: 'dark' | 'light' | 'system';
  haptics: boolean;
  reduceMotion: boolean;
  /** Keep raw text of unparsed screens locally for troubleshooting. */
  detectionLab: boolean;
  /** Accessibility-based screen reading is opt-in. */
  screenReading: boolean;
  /**
   * Per platform: RidePilot taps the driver app's own Accept button when an offer passes EVERY rule the
   * driver set. Off by default; needs screen reading. May breach a platform's terms: the driver's choice.
   */
  autoAccept: Record<PlatformId, boolean>;
  /** Price-only auto-accept: tap Accept when the fare is at least this many rupees. */
  autoAcceptMinFare: Record<PlatformId, number>;
  expenseMode: 'estimated' | 'logged';
  /** 0 = Sunday … 6; weeks in analytics start here. */
  weekStartsOn: 0 | 1;
}

export interface EarningsSummary {
  rides: number;
  gross: number;
  tips: number;
  deductions: number;
  vehicleCost: number;
  loggedExpenses: number;
  net: number;
  km: number;
  minutes: number;
  avgFare: number;
  perKm: number;
  perHour: number;
}

export interface BackupFile {
  app: 'ridepilot';
  schema: number;
  exportedAt: number;
  settings: unknown;
  data: unknown;
}
