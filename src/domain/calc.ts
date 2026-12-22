import { round2 } from './format';
import { Metric, MetricValue, Profitability, RideOffer, Vehicle } from './types';

/**
 * Profitability model.
 *
 * Everything here is an ESTIMATE built from numbers the driver typed in (mileage, fuel price,
 * maintenance, commission %). Nothing is presented as an actual platform deduction.
 *
 * The Kotlin side mirrors these formulas (android/.../engine/Profit.kt) and both are checked against
 * the shared golden cases in fixtures/engine-cases.json.
 */
export interface CalcContext {
  vehicle: Vehicle;
  /** Commission / deduction % the driver entered for this platform. null = unknown (treated as 0). */
  commissionPct: number | null;
  assumedSpeedKmph: number;
  perKmBasis: 'total' | 'trip';
  earningsBasis: 'gross' | 'net';
}

type OfferNumbers = Pick<
  RideOffer,
  'fare' | 'pickupDistanceKm' | 'pickupEtaMin' | 'tripDistanceKm' | 'tripDurationMin'
>;

export function fuelCostPerKm(vehicle: Vehicle): number {
  return vehicle.mileage > 0 ? vehicle.fuelPrice / vehicle.mileage : 0;
}

export function calculateProfitability(offer: OfferNumbers, ctx: CalcContext): Profitability {
  const fare = offer.fare;
  const pickupKm = offer.pickupDistanceKm;
  const tripKm = offer.tripDistanceKm;
  const speed = ctx.assumedSpeedKmph > 0 ? ctx.assumedSpeedKmph : 22;

  const totalKm = tripKm === null ? null : tripKm + (pickupKm ?? 0);

  const tripMin =
    offer.tripDurationMin ?? (tripKm !== null ? (tripKm / speed) * 60 : null);
  const pickupMin =
    offer.pickupEtaMin ?? (pickupKm !== null ? (pickupKm / speed) * 60 : null);
  const totalMin = tripMin === null ? null : tripMin + (pickupMin ?? 0);
  const durationEstimated =
    totalMin !== null && (offer.tripDurationMin === null || (pickupKm !== null && offer.pickupEtaMin === null));

  const fuelCost = totalKm === null ? null : (totalKm * ctx.vehicle.fuelPrice) / (ctx.vehicle.mileage || Infinity);
  const maintenance = totalKm === null ? null : totalKm * ctx.vehicle.maintenancePerKm;
  const platformDeduction = fare === null ? null : (fare * (ctx.commissionPct ?? 0)) / 100;
  const vehicleCost = fuelCost === null || maintenance === null ? null : fuelCost + maintenance;
  const netEarnings =
    fare === null || vehicleCost === null || platformDeduction === null
      ? null
      : fare - vehicleCost - platformDeduction;

  const earn = (gross: boolean) => (gross ? fare : netEarnings);
  const kmBase = ctx.perKmBasis === 'trip' ? tripKm : totalKm;
  const div = (a: number | null, b: number | null) =>
    a === null || b === null || b <= 0 ? null : a / b;

  const perKm = div(earn(true), kmBase);
  const perHour = div(earn(true), totalMin === null ? null : totalMin / 60);
  const netPerKm = div(earn(false), kmBase);
  const netPerHour = div(earn(false), totalMin === null ? null : totalMin / 60);

  return {
    grossFare: fare,
    pickupKm,
    tripKm,
    totalKm,
    totalMin,
    durationEstimated,
    fuelCost,
    maintenance,
    platformDeduction,
    vehicleCost,
    netEarnings,
    perKm,
    perHour,
    netPerKm,
    netPerHour,
  };
}

/** Resolves a rule metric to a number (or null if the offer did not expose what is needed). */
export function metricValue(
  metric: Metric,
  offer: OfferNumbers,
  p: Profitability,
  ctx: CalcContext,
): MetricValue {
  const net = ctx.earningsBasis === 'net';
  const speed = ctx.assumedSpeedKmph > 0 ? ctx.assumedSpeedKmph : 22;
  switch (metric) {
    case 'fare':
      return { value: offer.fare, estimated: false };
    case 'perKm':
      return { value: net ? p.netPerKm : p.perKm, estimated: false };
    case 'perHour':
      return { value: net ? p.netPerHour : p.perHour, estimated: p.durationEstimated };
    case 'netProfit':
      return { value: p.netEarnings, estimated: true };
    case 'pickupKm':
      return { value: offer.pickupDistanceKm, estimated: false };
    case 'pickupMin':
      if (offer.pickupEtaMin !== null) {
        return { value: offer.pickupEtaMin, estimated: false };
      }
      return {
        value: offer.pickupDistanceKm === null ? null : (offer.pickupDistanceKm / speed) * 60,
        estimated: true,
      };
    case 'tripKm':
      return { value: offer.tripDistanceKm, estimated: false };
    case 'tripMin':
      if (offer.tripDurationMin !== null) {
        return { value: offer.tripDurationMin, estimated: false };
      }
      return {
        value: offer.tripDistanceKm === null ? null : (offer.tripDistanceKm / speed) * 60,
        estimated: true,
      };
    case 'totalKm':
      return { value: p.totalKm, estimated: false };
  }
}

/** Values are compared at 2-decimal precision so display and decision never disagree. */
export const cmpValue = (n: number): number => round2(n);
