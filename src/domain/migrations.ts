import { DEFAULT_FILTERS, DEFAULT_NOTIFICATIONS, DEFAULT_PREFS, SCHEMA_VERSION } from './defaults';

/**
 * Persisted-state migrations. Each step upgrades from `version` to `version + 1`
 * and must be a pure function. Unknown / corrupt input falls back to defaults rather than crashing.
 */
type Json = Record<string, unknown>;
type Step = (state: Json) => Json;

const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** v0 was the pre-release dev shape: flat `minFare` and boolean `notifications`. */
const v0ToV1: Step = s => {
  const next: Json = { ...s };
  if (typeof s.minFare === 'number' && !isObj(s.filters)) {
    next.filters = {
      ...DEFAULT_FILTERS,
      global: { ...DEFAULT_FILTERS.global, minFare: s.minFare },
    };
    delete next.minFare;
  }
  if (typeof s.notifications === 'boolean') {
    next.notifications = { ...DEFAULT_NOTIFICATIONS, offerAlerts: s.notifications };
  }
  if (!isObj(next.prefs)) {
    next.prefs = { ...DEFAULT_PREFS };
  }
  return next;
};

const STEPS: Step[] = [v0ToV1];

export function migrateState(input: unknown, fromVersion: number): Json {
  let state: Json = isObj(input) ? { ...input } : {};
  let v = Number.isFinite(fromVersion) && fromVersion >= 0 ? Math.floor(fromVersion) : 0;
  if (v > SCHEMA_VERSION) {
    // Written by a newer build: keep as-is, never downgrade data silently.
    return state;
  }
  while (v < SCHEMA_VERSION) {
    const step = STEPS[v];
    try {
      state = step ? step(state) : state;
    } catch {
      state = {};
    }
    v += 1;
  }
  return state;
}
