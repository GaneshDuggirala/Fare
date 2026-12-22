import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { compileNativeConfig } from '../domain/nativeConfig';
import { Native, NativeHealth, onNativeEvent, PermissionStatus, PlatformInfo } from '../native/RidePilotNative';
import { evaluateWithSettings, makeCalcContext } from './engine';
import { useData } from '../state/dataStore';
import { useSettings } from '../state/settingsStore';

/** Drains the native inbox into the local database. Returns how many entries were imported. */
export async function importInbox(): Promise<number> {
  const r = await Native.drainInbox();
  if (!r.ok || r.value.length === 0) return 0;
  const n = useData.getState().ingest(r.value);
  // An auto-accepted offer becomes an "accepted" ride right away; the driver completes/reconciles it later.
  const s = useSettings.getState();
  r.value.forEach(e => {
    if (e.type !== 'auto' || !e.tapped) return;
    const d = useData.getState();
    const o = d.offers.find(x => x.id === e.id);
    if (!o || d.rides.some(x => x.offerId === o.id)) return;
    const ev = evaluateWithSettings(o, s);
    d.recordFromOffer({ ...o, driverAction: 'accepted' }, 'accepted', ev.verdict, makeCalcContext(s.vehicle, s.filters, s.platforms, o.platform));
  });
  return n;
}

export function pushConfig(): Promise<unknown> {
  const s = useSettings.getState();
  return Native.syncConfig(compileNativeConfig({ vehicle: s.vehicle, filters: s.filters, platforms: s.platforms, notifications: s.notifications, prefs: s.prefs }));
}

/**
 * Keeps the Kotlin side in step with the settings (it evaluates offers while the app is closed)
 * and imports detected offers whenever the app is open or comes to the foreground.
 */
export function useNativeSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return undefined;
    let t: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => void pushConfig(), 250);
    };
    void pushConfig().then(importInbox);
    const unsub = useSettings.subscribe(schedule);
    const off = onNativeEvent('ridepilot:inbox', () => void importInbox());
    const app = AppState.addEventListener('change', st => {
      if (st === 'active') {
        void Native.ensureListenerBound();
        void importInbox();
      }
    });
    return () => {
      if (t) clearTimeout(t);
      unsub();
      off();
      app.remove();
    };
  }, [enabled]);
}

export interface IntegrationState {
  loading: boolean;
  error: string | null;
  permissions: PermissionStatus | null;
  health: NativeHealth | null;
  platforms: PlatformInfo[];
  refresh: () => Promise<void>;
}

export function useIntegration(): IntegrationState {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<PermissionStatus | null>(null);
  const [health, setHealth] = useState<NativeHealth | null>(null);
  const [platforms, setPlatforms] = useState<PlatformInfo[]>([]);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    const [p, h, i] = await Promise.all([Native.permissions(), Native.health(), Native.platformInfo()]);
    if (!alive.current) return;
    if (!p.ok) setError(p.error);
    else setError(null);
    if (p.ok) setPermissions(p.value);
    if (h.ok) setHealth(h.value);
    if (i.ok) setPlatforms(i.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const off = onNativeEvent('ridepilot:health', () => void refresh());
    const offInbox = onNativeEvent('ridepilot:inbox', () => void refresh());
    const app = AppState.addEventListener('change', st => st === 'active' && void refresh());
    return () => {
      alive.current = false;
      off();
      offInbox();
      app.remove();
    };
  }, [refresh]);

  return { loading, error, permissions, health, platforms, refresh };
}

export type PlatformStatus = 'not_installed' | 'setup_needed' | 'paused' | 'listening' | 'waiting' | 'degraded';

/** Single source of truth for "is this platform actually being watched?". */
export function platformStatus(
  id: 'rapido' | 'uber' | 'ola',
  enabled: boolean,
  i: Pick<IntegrationState, 'permissions' | 'health' | 'platforms'>,
  screenReading: boolean,
): { status: PlatformStatus; label: string; detail: string } {
  const info = i.platforms.find(p => p.id === id);
  if (info && !info.installed) return { status: 'not_installed', label: 'App not installed', detail: 'The driver app was not found on this phone.' };
  if (!enabled) return { status: 'paused', label: 'Paused', detail: 'Monitoring is switched off for this platform.' };
  const perms = i.permissions;
  const nl = !!perms?.notificationListener;
  const sr = screenReading && !!perms?.accessibility;
  if (!nl && !sr) return { status: 'setup_needed', label: 'Setup needed', detail: 'Grant notification access so RidePilot can see offers.' };
  if (nl && i.health && !i.health.listenerConnected) return { status: 'degraded', label: 'Reconnecting', detail: 'Notification access is on but the listener is not connected. Open battery guidance.' };
  const h = i.health?.platforms[id];
  if (h && h.lastOfferAt > 0) return { status: 'listening', label: 'Listening', detail: 'Offers from this app have been detected.' };
  if (h && h.lastSeenAt > 0) return { status: 'listening', label: 'Listening', detail: 'Activity seen from this app, no offer detected yet.' };
  return { status: 'waiting', label: 'Ready, no activity yet', detail: 'Go online in the driver app and wait for a request.' };
}
