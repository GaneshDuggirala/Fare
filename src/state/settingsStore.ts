import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import {
  DEFAULT_DRIVER,
  DEFAULT_FILTERS,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_PLATFORMS,
  DEFAULT_PREFS,
  DEFAULT_VEHICLE,
  SCHEMA_VERSION,
} from '../domain/defaults';
import { migrateState } from '../domain/migrations';
import {
  AppPreferences,
  CustomRule,
  Driver,
  FilterSettings,
  NotificationPreference,
  PlatformConnection,
  PlatformId,
  Thresholds,
  Vehicle,
} from '../domain/types';
import { zustandStorage } from './storage';

export interface SettingsState {
  onboarded: boolean;
  driver: Driver;
  vehicle: Vehicle;
  filters: FilterSettings;
  platforms: Record<PlatformId, PlatformConnection>;
  notifications: NotificationPreference;
  prefs: AppPreferences;
  /** whether the driver acknowledged the permission explainer */
  consentedAt: number | null;
  setOnboarded: (v: boolean) => void;
  setDriver: (p: Partial<Driver>) => void;
  setVehicle: (p: Partial<Vehicle>) => void;
  setGlobalThreshold: <K extends keyof Thresholds>(k: K, v: Thresholds[K]) => void;
  setStrictness: (k: keyof Thresholds, s: 'must' | 'prefer') => void;
  setPlatformOverride: (id: PlatformId, patch: Partial<Thresholds> | null) => void;
  setFilterOption: (p: Partial<Pick<FilterSettings, 'perKmBasis' | 'earningsBasis' | 'assumedSpeedKmph'>>) => void;
  upsertCustomRule: (r: CustomRule) => void;
  removeCustomRule: (id: string) => void;
  setPlatform: (id: PlatformId, p: Partial<PlatformConnection>) => void;
  setNotifications: (p: Partial<NotificationPreference>) => void;
  setPrefs: (p: Partial<AppPreferences>) => void;
  setConsent: (at: number | null) => void;
  replaceAll: (s: Partial<SettingsState>) => void;
  resetAll: () => void;
}

const initial = () => ({
  onboarded: false,
  driver: DEFAULT_DRIVER,
  vehicle: DEFAULT_VEHICLE,
  filters: DEFAULT_FILTERS,
  platforms: DEFAULT_PLATFORMS,
  notifications: DEFAULT_NOTIFICATIONS,
  prefs: DEFAULT_PREFS,
  consentedAt: null as number | null,
});

export const useSettings = create<SettingsState>()(
  persist(
    set => ({
      ...initial(),
      setOnboarded: v => set({ onboarded: v }),
      setDriver: p => set(s => ({ driver: { ...s.driver, ...p } })),
      setVehicle: p => set(s => ({ vehicle: { ...s.vehicle, ...p } })),
      setGlobalThreshold: (k, v) => set(s => ({ filters: { ...s.filters, global: { ...s.filters.global, [k]: v } } })),
      setStrictness: (k, v) => set(s => ({ filters: { ...s.filters, strictness: { ...s.filters.strictness, [k]: v } } })),
      setPlatformOverride: (id, patch) =>
        set(s => ({
          filters: {
            ...s.filters,
            platformOverrides: { ...s.filters.platformOverrides, [id]: patch === null ? {} : { ...s.filters.platformOverrides[id], ...patch } },
          },
        })),
      setFilterOption: p => set(s => ({ filters: { ...s.filters, ...p } })),
      upsertCustomRule: r =>
        set(s => {
          const has = s.filters.customRules.some(x => x.id === r.id);
          const customRules = has ? s.filters.customRules.map(x => (x.id === r.id ? r : x)) : [...s.filters.customRules, r];
          return { filters: { ...s.filters, customRules } };
        }),
      removeCustomRule: id => set(s => ({ filters: { ...s.filters, customRules: s.filters.customRules.filter(r => r.id !== id) } })),
      setPlatform: (id, p) => set(s => ({ platforms: { ...s.platforms, [id]: { ...s.platforms[id], ...p } } })),
      setNotifications: p => set(s => ({ notifications: { ...s.notifications, ...p } })),
      setPrefs: p => set(s => ({ prefs: { ...s.prefs, ...p } })),
      setConsent: at => set({ consentedAt: at }),
      replaceAll: s => set(s),
      resetAll: () => set(initial()),
    }),
    {
      name: 'ridepilot.settings',
      version: SCHEMA_VERSION,
      storage: createJSONStorage(() => zustandStorage),
      skipHydration: true,
      migrate: (persisted, version) => migrateState(persisted, version) as unknown as SettingsState,
      partialize: s => ({
        onboarded: s.onboarded,
        driver: s.driver,
        vehicle: s.vehicle,
        filters: s.filters,
        platforms: s.platforms,
        notifications: s.notifications,
        prefs: s.prefs,
        consentedAt: s.consentedAt,
      }) as unknown as SettingsState,
    },
  ),
);

export function settingsSnapshot() {
  const s = useSettings.getState();
  return {
    onboarded: s.onboarded,
    driver: s.driver,
    vehicle: s.vehicle,
    filters: s.filters,
    platforms: s.platforms,
    notifications: s.notifications,
    prefs: s.prefs,
    consentedAt: s.consentedAt,
  };
}
