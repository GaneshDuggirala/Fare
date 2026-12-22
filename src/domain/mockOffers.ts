import { PlatformId, RideOffer } from './types';

/**
 * Development / demo offers. They are ONLY ever created when the driver taps
 * "Simulate an offer" (clearly labelled as a simulation). They are never injected as live data.
 */
type Seed = Omit<RideOffer, 'id' | 'receivedAt' | 'source' | 'driverAction' | 'withdrawnAt'>;

export const MOCK_SEEDS: Seed[] = [
  {
    platform: 'rapido', fare: 142, pickupLocation: 'Madhapur Metro', destination: 'Kondapur',
    pickupDistanceKm: 1.2, pickupEtaMin: 5, tripDistanceKm: 6.1, tripDurationMin: 22, rideType: 'Bike',
    confidence: 1,
  },
  {
    platform: 'rapido', fare: 62, pickupLocation: 'Gachibowli', destination: 'Nanakramguda',
    pickupDistanceKm: 3.8, pickupEtaMin: 14, tripDistanceKm: 2.4, tripDurationMin: 11, rideType: 'Bike',
    confidence: 1,
  },
  {
    platform: 'uber', fare: 236, pickupLocation: 'HITEC City', destination: 'Banjara Hills',
    pickupDistanceKm: 2.1, pickupEtaMin: 7, tripDistanceKm: 11.4, tripDurationMin: 34, rideType: 'Moto',
    confidence: 1,
  },
  {
    platform: 'uber', fare: 118, pickupLocation: 'Jubilee Hills', destination: null,
    pickupDistanceKm: 0.9, pickupEtaMin: 4, tripDistanceKm: null, tripDurationMin: null, rideType: 'UberX',
    confidence: 0.55,
  },
  {
    platform: 'ola', fare: 188, pickupLocation: 'Kukatpally', destination: 'Secunderabad',
    pickupDistanceKm: 2.6, pickupEtaMin: 9, tripDistanceKm: 12.2, tripDurationMin: 38, rideType: 'Auto',
    confidence: 1,
  },
  {
    platform: 'ola', fare: 96, pickupLocation: 'Ameerpet', destination: 'Begumpet',
    pickupDistanceKm: 2.9, pickupEtaMin: 10, tripDistanceKm: 3.2, tripDurationMin: 16, rideType: 'Mini',
    confidence: 1,
  },
];

let cursor = 0;

export function makeSimulatedOffer(platform?: PlatformId, now = Date.now()): RideOffer {
  const pool = platform ? MOCK_SEEDS.filter(s => s.platform === platform) : MOCK_SEEDS;
  const seed = pool[cursor % pool.length];
  cursor += 1;
  return {
    ...seed,
    id: `sim_${now.toString(36)}${cursor}`,
    receivedAt: now,
    source: 'mock',
    driverAction: null,
    withdrawnAt: null,
  };
}

/**
 * Text for "Simulate an offer". It goes through the REAL native pipeline (parser, rules, alert, inbox)
 * but is stored with source "mock" and labelled "Simulated" everywhere in the UI.
 */
export const SIMULATIONS: Record<PlatformId, string[]> = {
  rapido: [
    "New ride request\n₹142 • Pickup 1.2 km • Drop 6.1 km • Bike",
    "New ride request\n₹62 • Pickup 3.8 km • Drop 2.4 km • Bike",
    "New ride request\nTap to view details",
  ],
  uber: [
    "Trip request\nUberX\n₹236.00\n8 min (2.1 km) away\nTrip: 34 min (11.4 km)\nAccept",
    "Trip request\nMoto\n₹118 • Pickup 0.9 km away",
  ],
  ola: [
    "New ride request\nPickup: Kukatpally Housing Board (2.6 km) | Drop: Secunderabad Station | ₹188 | Auto",
    "New ride request\nPickup: Ameerpet (2.9 km) | Drop: Begumpet (3.2 km) | ₹96 | Mini",
  ],
};
let simCursor = 0;
export function nextSimulation(p: PlatformId): string {
  const list = SIMULATIONS[p];
  const t = list[simCursor % list.length];
  simCursor += 1;
  return t;
}
