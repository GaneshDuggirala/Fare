import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { calculateProfitability, CalcContext } from '../domain/calc';
import { SCHEMA_VERSION } from '../domain/defaults';
import { uid } from '../domain/format';
import { migrateState } from '../domain/migrations';
import { Expense, PlatformId, RideOffer, RideRecord, Verdict } from '../domain/types';
import { InboxEntry } from '../native/RidePilotNative';
import { zustandStorage } from './storage';

export const MAX_OFFERS = 150;

export interface DataState {
  offers: RideOffer[];
  /** verdict + headline that the native side showed in its alert (for diagnostics) */
  nativeVerdicts: Record<string, string>;
  rides: RideRecord[];
  expenses: Expense[];
  ingest: (entries: InboxEntry[]) => number;
  addOffer: (o: RideOffer) => void;
  removeOffer: (id: string) => void;
  clearOffers: () => void;
  markOffer: (id: string, action: 'accepted' | 'skipped' | null) => void;
  /** Converts an offer into a ride record based on what the driver did in the platform app. */
  recordFromOffer: (o: RideOffer, status: 'accepted' | 'skipped', verdict: Verdict | null, ctx: CalcContext) => RideRecord;
  addRide: (r: RideRecord) => void;
  updateRide: (id: string, patch: Partial<RideRecord>) => void;
  deleteRide: (id: string) => void;
  addExpense: (e: Omit<Expense, 'id'>) => void;
  deleteExpense: (id: string) => void;
  replaceData: (d: { rides: RideRecord[]; expenses: Expense[] }) => void;
  wipe: () => void;
}

export function blankRide(p: Partial<RideRecord> & { platform: PlatformId; fare: number }): RideRecord {
  return {
    id: uid('ride'),
    status: 'completed',
    at: Date.now(),
    offerId: null,
    manual: true,
    rideType: null,
    pickupLocation: null,
    destination: null,
    pickupKm: null,
    tripKm: null,
    durationMin: null,
    verdict: null,
    fuelCost: 0,
    maintenance: 0,
    platformDeduction: 0,
    actualEarnings: null,
    actualKm: null,
    actualMin: null,
    reconciledAt: null,
    tip: 0,
    note: '',
    ...p,
  };
}

export const useData = create<DataState>()(
  persist(
    (set, get) => ({
      offers: [],
      nativeVerdicts: {},
      rides: [],
      expenses: [],
      ingest: entries => {
        let changed = 0;
        set(s => {
          let offers = s.offers;
          const nv = { ...s.nativeVerdicts };
          entries.forEach(e => {
            if (e.type === 'offer') {
              const o = e.offer;
              const i = offers.findIndex(x => x.id === o.id);
              if (i >= 0) {
                const prev = offers[i];
                offers = offers.map((x, k) => (k === i ? { ...o, driverAction: prev.driverAction ?? null, withdrawnAt: prev.withdrawnAt ?? null } : x));
              } else {
                offers = [{ ...o, driverAction: null, withdrawnAt: null }, ...offers];
              }
              nv[o.id] = e.nativeVerdict;
              changed += 1;
            } else if (e.type === 'auto') {
              if (e.tapped) offers = offers.map(x => (x.id === e.id ? { ...x, driverAction: 'accepted', autoAccepted: true } : x));
              changed += 1;
            } else {
              offers = offers.map(x => (x.id === e.id ? { ...x, withdrawnAt: e.at } : x));
              changed += 1;
            }
          });
          offers = offers.sort((a, b) => b.receivedAt - a.receivedAt).slice(0, MAX_OFFERS);
          return { offers, nativeVerdicts: nv };
        });
        return changed;
      },
      addOffer: o => set(s => ({ offers: [o, ...s.offers].slice(0, MAX_OFFERS) })),
      removeOffer: id => set(s => ({ offers: s.offers.filter(o => o.id !== id) })),
      clearOffers: () => set({ offers: [], nativeVerdicts: {} }),
      markOffer: (id, action) => set(s => ({ offers: s.offers.map(o => (o.id === id ? { ...o, driverAction: action } : o)) })),
      recordFromOffer: (o, status, verdict, ctx) => {
        const p = calculateProfitability(o, ctx);
        const existing = get().rides.find(r => r.offerId === o.id);
        const rec = blankRide({
          ...(existing ?? {}),
          platform: o.platform,
          fare: o.fare ?? 0,
          status,
          at: o.receivedAt,
          offerId: o.id,
          manual: false,
          rideType: o.rideType,
          pickupLocation: o.pickupLocation,
          destination: o.destination,
          pickupKm: o.pickupDistanceKm,
          tripKm: o.tripDistanceKm,
          durationMin: p.totalMin,
          verdict,
          fuelCost: p.fuelCost ?? 0,
          maintenance: p.maintenance ?? 0,
          platformDeduction: p.platformDeduction ?? 0,
        });
        set(s => ({
          rides: existing ? s.rides.map(r => (r.id === existing.id ? rec : r)) : [rec, ...s.rides],
          offers: s.offers.map(x => (x.id === o.id ? { ...x, driverAction: status === 'accepted' ? 'accepted' : 'skipped' } : x)),
        }));
        return rec;
      },
      addRide: r => set(s => ({ rides: [r, ...s.rides] })),
      updateRide: (id, patch) => set(s => ({ rides: s.rides.map(r => (r.id === id ? { ...r, ...patch } : r)) })),
      deleteRide: id => set(s => ({ rides: s.rides.filter(r => r.id !== id) })),
      addExpense: e => set(s => ({ expenses: [{ ...e, id: uid('exp') }, ...s.expenses] })),
      deleteExpense: id => set(s => ({ expenses: s.expenses.filter(e => e.id !== id) })),
      replaceData: d => set({ rides: d.rides, expenses: d.expenses }),
      wipe: () => set({ offers: [], nativeVerdicts: {}, rides: [], expenses: [] }),
    }),
    {
      name: 'ridepilot.data',
      version: SCHEMA_VERSION,
      storage: createJSONStorage(() => zustandStorage),
      skipHydration: true,
      migrate: (persisted, version) => migrateState(persisted, version) as unknown as DataState,
      partialize: s => ({ offers: s.offers, nativeVerdicts: s.nativeVerdicts, rides: s.rides, expenses: s.expenses }) as unknown as DataState,
    },
  ),
);
