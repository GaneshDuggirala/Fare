import fixtures from '../fixtures/engine-cases.json';
import { CalcContext, calculateProfitability } from '../src/domain/calc';
import { DEFAULT_FILTERS, DEFAULT_VEHICLE } from '../src/domain/defaults';
import { buildRules, evaluateOffer, newCustomRule } from '../src/domain/rules';
import { FareRule, RideOffer } from '../src/domain/types';

const base = fixtures.defaults;

function makeOffer(o: Record<string, number | null>): RideOffer {
  return {
    id: 't',
    platform: 'rapido',
    receivedAt: 0,
    source: 'mock',
    fare: null,
    pickupLocation: null,
    destination: null,
    pickupDistanceKm: null,
    pickupEtaMin: null,
    tripDistanceKm: null,
    tripDurationMin: null,
    rideType: null,
    confidence: 1,
    ...o,
  } as RideOffer;
}

const r2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);

describe('engine golden cases (shared with Kotlin)', () => {
  fixtures.cases.forEach(c => {
    it(c.name, () => {
      const k = c as Record<string, unknown>;
      const ctx: CalcContext = {
        vehicle: {
          ...DEFAULT_VEHICLE,
          mileage: base.mileage,
          fuelPrice: base.fuelPrice,
          maintenancePerKm: base.maintenancePerKm,
        },
        commissionPct: (k.commissionPct as number | undefined) ?? base.commissionPct,
        assumedSpeedKmph: base.assumedSpeedKmph,
        perKmBasis: (k.perKmBasis as 'total' | 'trip') ?? (base.perKmBasis as 'total'),
        earningsBasis: (k.earningsBasis as 'gross' | 'net') ?? (base.earningsBasis as 'gross'),
      };
      const rules = ((k.rules as FareRule[] | undefined) ?? base.rules) as FareRule[];
      const ev = evaluateOffer(makeOffer(c.offer), rules, ctx);
      expect(ev.verdict).toBe(c.expect.verdict);
      const p = ev.profitability as unknown as Record<string, number | null>;
      Object.entries((c.expect as { metrics?: Record<string, number | null> }).metrics ?? {}).forEach(
        ([key, want]) => {
          expect({ key, got: r2(p[key]) }).toEqual({ key, got: want });
        },
      );
      Object.entries(c.expect.outcomes as Record<string, string>).forEach(([id, want]) => {
        expect({ id, got: ev.results.find(r => r.ruleId === id)?.outcome }).toEqual({ id, got: want });
      });
    });
  });
});

describe('buildRules', () => {
  it('uses global thresholds and skips disabled ones', () => {
    const rules = buildRules(DEFAULT_FILTERS, 'uber').map(r => r.id);
    expect(rules).toEqual(['minFare', 'minPerKm', 'minPerHour', 'maxPickupKm']);
  });

  it('applies per-platform overrides, including disabling a threshold with null', () => {
    const f = {
      ...DEFAULT_FILTERS,
      platformOverrides: {
        ...DEFAULT_FILTERS.platformOverrides,
        uber: { minFare: 150, maxPickupKm: null },
      },
    };
    const uber = buildRules(f, 'uber');
    expect(uber.find(r => r.id === 'minFare')?.value).toBe(150);
    expect(uber.find(r => r.id === 'maxPickupKm')).toBeUndefined();
    const rapido = buildRules(f, 'rapido');
    expect(rapido.find(r => r.id === 'minFare')?.value).toBe(80);
    expect(rapido.find(r => r.id === 'maxPickupKm')?.value).toBe(3);
  });

  it('includes enabled custom rules for the matching platform only', () => {
    const custom = newCustomRule({ label: 'Long trips', metric: 'tripKm', op: '>=', value: 8, platform: 'ola' });
    const off = { ...newCustomRule({ metric: 'fare', value: 1 }), enabled: false };
    const f = { ...DEFAULT_FILTERS, customRules: [custom, off] };
    expect(buildRules(f, 'ola').some(r => r.id === custom.id)).toBe(true);
    expect(buildRules(f, 'uber').some(r => r.id === custom.id)).toBe(false);
    expect(buildRules(f, 'ola').some(r => r.id === off.id)).toBe(false);
  });
});

describe('explanations', () => {
  it('explains a failed minimum in plain language', () => {
    const ev = evaluateOffer(
      makeOffer({ fare: 72, pickupDistanceKm: 1, pickupEtaMin: 4, tripDistanceKm: 5, tripDurationMin: 15 }),
      buildRules(DEFAULT_FILTERS, 'rapido'),
      {
        vehicle: DEFAULT_VEHICLE,
        commissionPct: null,
        assumedSpeedKmph: 22,
        perKmBasis: 'total',
        earningsBasis: 'gross',
      },
    );
    const fare = ev.results.find(r => r.ruleId === 'minFare');
    expect(fare?.message).toBe('Fare ₹72 is below your ₹80 minimum.');
    expect(ev.verdict).toBe('REJECT');
    expect(ev.headline).toContain('Fare ₹72 is below your ₹80 minimum.');
  });

  it('says so when a value is not shown instead of guessing', () => {
    const ev = evaluateOffer(
      makeOffer({ fare: 150, pickupDistanceKm: null }),
      buildRules(DEFAULT_FILTERS, 'rapido').filter(r => r.id === 'maxPickupKm'),
      {
        vehicle: DEFAULT_VEHICLE,
        commissionPct: null,
        assumedSpeedKmph: 22,
        perKmBasis: 'total',
        earningsBasis: 'gross',
      },
    );
    expect(ev.results[0].outcome).toBe('unknown');
    expect(ev.results[0].message).toContain('could not be checked');
    expect(ev.verdict).toBe('REVIEW');
  });
});

describe('profitability edge cases', () => {
  const ctx: CalcContext = {
    vehicle: { ...DEFAULT_VEHICLE, mileage: 0 },
    commissionPct: null,
    assumedSpeedKmph: 0,
    perKmBasis: 'total',
    earningsBasis: 'gross',
  };

  it('never divides by zero mileage or speed', () => {
    const p = calculateProfitability(
      { fare: 100, pickupDistanceKm: 1, pickupEtaMin: null, tripDistanceKm: 5, tripDurationMin: null },
      ctx,
    );
    expect(Number.isFinite(p.fuelCost ?? 0)).toBe(true);
    expect(Number.isFinite(p.totalMin ?? 0)).toBe(true);
  });

  it('returns nulls, not zeros, when the offer has no numbers', () => {
    const p = calculateProfitability(
      { fare: null, pickupDistanceKm: null, pickupEtaMin: null, tripDistanceKm: null, tripDurationMin: null },
      ctx,
    );
    expect(p.netEarnings).toBeNull();
    expect(p.perKm).toBeNull();
    expect(p.perHour).toBeNull();
  });
});
