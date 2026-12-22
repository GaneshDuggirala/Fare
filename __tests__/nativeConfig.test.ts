import { compileNativeConfig } from '../src/domain/nativeConfig';
import { DEFAULT_FILTERS, DEFAULT_NOTIFICATIONS, DEFAULT_PLATFORMS, DEFAULT_PREFS, DEFAULT_VEHICLE } from '../src/domain/defaults';

const base = { vehicle: DEFAULT_VEHICLE, filters: DEFAULT_FILTERS, platforms: DEFAULT_PLATFORMS, notifications: DEFAULT_NOTIFICATIONS, prefs: DEFAULT_PREFS };

describe('native config: auto-accept', () => {
  it('sends the price-only minimum fare per platform', () => {
    const prefs = { ...DEFAULT_PREFS, autoAccept: { rapido: true, uber: false, ola: false }, autoAcceptMinFare: { rapido: 45, uber: 100, ola: 100 }, screenReading: true };
    expect(compileNativeConfig({ ...base, prefs }).prefs.autoAcceptMinFare.rapido).toBe(45);
  });

  it('sends the price-only minimum fare per platform', () => {
    const prefs = { ...DEFAULT_PREFS, autoAccept: { rapido: true, uber: false, ola: false }, autoAcceptMinFare: { rapido: 45, uber: 100, ola: 100 }, screenReading: true };
    expect(compileNativeConfig({ ...base, prefs }).prefs.autoAcceptMinFare.rapido).toBe(45);
  });

  it('is off for every platform by default', () => {
    expect(compileNativeConfig(base).prefs.autoAccept).toEqual({ rapido: false, uber: false, ola: false });
  });

  it('is only effective when screen reading is on', () => {
    const prefs = { ...DEFAULT_PREFS, autoAccept: { rapido: true, uber: false, ola: false }, screenReading: false };
    expect(compileNativeConfig({ ...base, prefs }).prefs.autoAccept.rapido).toBe(false);
    expect(compileNativeConfig({ ...base, prefs: { ...prefs, screenReading: true } }).prefs.autoAccept.rapido).toBe(true);
  });

  it('is off for a platform that is switched off', () => {
    const prefs = { ...DEFAULT_PREFS, autoAccept: { rapido: true, uber: true, ola: false }, screenReading: true };
    const platforms = { ...DEFAULT_PLATFORMS, uber: { ...DEFAULT_PLATFORMS.uber, enabled: false } };
    const c = compileNativeConfig({ ...base, prefs, platforms });
    expect(c.prefs.autoAccept).toEqual({ rapido: true, uber: false, ola: false });
  });

  it('survives settings saved before auto-accept existed', () => {
    const { autoAccept: _drop, ...old } = DEFAULT_PREFS;
    const c = compileNativeConfig({ ...base, prefs: old as never });
    expect(c.prefs.autoAccept).toEqual({ rapido: false, uber: false, ola: false });
  });

  it('is off for every platform while off duty', () => {
    const prefs = { ...DEFAULT_PREFS, autoAccept: { rapido: true, uber: true, ola: true }, screenReading: true, onDuty: false };
    expect(compileNativeConfig({ ...base, prefs }).prefs.autoAccept).toEqual({ rapido: false, uber: false, ola: false });
  });
});
