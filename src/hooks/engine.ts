import { useMemo } from 'react';
import { CalcContext } from '../domain/calc';
import { buildRules, evaluateOffer } from '../domain/rules';
import { Evaluation, FilterSettings, PlatformConnection, PlatformId, RideOffer, Vehicle } from '../domain/types';
import { useSettings } from '../state/settingsStore';

export function makeCalcContext(vehicle: Vehicle, filters: FilterSettings, platforms: Record<PlatformId, PlatformConnection>, platform: PlatformId): CalcContext {
  return {
    vehicle,
    commissionPct: platforms[platform].commissionPct,
    assumedSpeedKmph: filters.assumedSpeedKmph,
    perKmBasis: filters.perKmBasis,
    earningsBasis: filters.earningsBasis,
  };
}

export function evaluateWithSettings(offer: RideOffer, s: Pick<ReturnType<typeof useSettings.getState>, 'vehicle' | 'filters' | 'platforms'>): Evaluation {
  return evaluateOffer(offer, buildRules(s.filters, offer.platform), makeCalcContext(s.vehicle, s.filters, s.platforms, offer.platform));
}

export function useEvaluation(offer: RideOffer | null | undefined): Evaluation | null {
  const vehicle = useSettings(s => s.vehicle);
  const filters = useSettings(s => s.filters);
  const platforms = useSettings(s => s.platforms);
  return useMemo(() => (offer ? evaluateWithSettings(offer, { vehicle, filters, platforms }) : null), [offer, vehicle, filters, platforms]);
}

export function useCalcFor(platform: PlatformId): CalcContext {
  const vehicle = useSettings(s => s.vehicle);
  const filters = useSettings(s => s.filters);
  const platforms = useSettings(s => s.platforms);
  return useMemo(() => makeCalcContext(vehicle, filters, platforms, platform), [vehicle, filters, platforms, platform]);
}
