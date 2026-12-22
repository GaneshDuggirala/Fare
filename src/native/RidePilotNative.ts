import { DeviceEventEmitter, NativeModules, Platform as RNPlatform } from 'react-native';
import { NativeConfig } from '../domain/nativeConfig';
import { PlatformId, RideOffer } from '../domain/types';

/** Typed, defensive wrapper over the Kotlin module. Never throws: callers get a Result. */
export interface PlatformInfo {
  id: PlatformId;
  packageName: string;
  installed: boolean;
  versionName: string | null;
  launchable: boolean;
}

export interface PermissionStatus {
  notificationListener: boolean;
  accessibility: boolean;
  postNotifications: boolean;
  batteryUnrestricted: boolean;
  sdk: number;
  manufacturer: string;
  model: string;
  needsRestrictedSettingsStep: boolean;
}

export interface PlatformHealth {
  lastSeenAt: number;
  lastOfferAt: number;
  notificationsSeen: number;
  screensSeen: number;
  offersParsed: number;
  ignored: number;
  lastIgnoreReason: string | null;
  lastOffer: (Partial<RideOffer> & { nativeVerdict?: string }) | null;
}

export interface NativeHealth {
  listenerConnected: boolean;
  listenerConnectedAt: number;
  listenerDisconnectedAt: number;
  accessibilityConnected: boolean;
  accessibilityConnectedAt: number;
  lastError: string | null;
  lastErrorAt: number;
  inboxPending: number;
  platforms: Record<PlatformId, PlatformHealth>;
}

export type InboxEntry =
  | { type: 'offer'; offer: RideOffer; nativeVerdict: string; headline: string }
  | { type: 'withdrawn'; id: string; at: number }
  | { type: 'auto'; id: string; tapped: boolean; at: number };

export interface Capture {
  at: number;
  platform: PlatformId;
  source: string;
  reason: string;
  text: string;
}

export type ParseResult =
  | { kind: 'offer'; offer: RideOffer }
  | { kind: 'withdrawn' | 'not_offer'; reason: string };

export type SettingsKind =
  | 'notificationListener'
  | 'accessibility'
  | 'appNotifications'
  | 'battery'
  | 'appDetails'
  | 'autostart'
  | `platform:${PlatformId}`;

interface Raw {
  getPlatformInfo(): Promise<string>;
  getPermissionStatus(): Promise<string>;
  openSettings(kind: string): Promise<string>;
  getBatteryGuidance(): Promise<string>;
  getStorageKey(): Promise<string>;
  syncConfig(json: string): Promise<string>;
  drainInbox(): Promise<string>;
  getHealth(): Promise<string>;
  resetHealth(): Promise<string>;
  ensureListenerBound(): Promise<string>;
  parseText(platform: string, text: string): Promise<string>;
  getCaptures(): Promise<string>;
  clearCaptures(): Promise<string>;
  launchPlatformApp(platform: string): Promise<string>;
  postAlert(channel: string, title: string, text: string, link: string): Promise<string>;
  simulateOffer(platform: string, text: string): Promise<string>;
  haptic(kind: string): void;
  saveToDownloads(name: string, mime: string, content: string): Promise<string>;
  pickTextFile(): Promise<string | null>;
}

const raw: Raw | undefined =
  RNPlatform.OS === 'android' ? (NativeModules.RidePilotNative as Raw | undefined) : undefined;

export const nativeAvailable = (): boolean => !!raw;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

async function call<T>(fn: (r: Raw) => Promise<string>, parse: (s: string) => T): Promise<Result<T>> {
  if (!raw) {
    return { ok: false, error: 'Android native module is not available on this device.' };
  }
  try {
    return { ok: true, value: parse(await fn(raw)) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

const json = <T,>(s: string): T => JSON.parse(s) as T;
const bool = (s: string): boolean => s === 'true';

export const Native = {
  platformInfo: () => call(r => r.getPlatformInfo(), json<PlatformInfo[]>),
  permissions: () => call(r => r.getPermissionStatus(), json<PermissionStatus>),
  openSettings: (k: SettingsKind) => call(r => r.openSettings(k), bool),
  batteryGuidance: () => call(r => r.getBatteryGuidance(), json<{ manufacturer: string; steps: string[] }>),
  storageKey: () => call(r => r.getStorageKey(), json<{ key: string; hardwareProtected: boolean }>),
  syncConfig: (c: NativeConfig) => call(r => r.syncConfig(JSON.stringify(c)), bool),
  drainInbox: () => call(r => r.drainInbox(), json<InboxEntry[]>),
  health: () => call(r => r.getHealth(), json<NativeHealth>),
  resetHealth: () => call(r => r.resetHealth(), bool),
  ensureListenerBound: () => call(r => r.ensureListenerBound(), bool),
  parseText: (p: PlatformId, text: string) => call(r => r.parseText(p, text), json<ParseResult>),
  captures: () => call(r => r.getCaptures(), json<Capture[]>),
  clearCaptures: () => call(r => r.clearCaptures(), bool),
  launchPlatformApp: (p: PlatformId) => call(r => r.launchPlatformApp(p), bool),
  postAlert: (channel: 'target' | 'integration' | 'test', title: string, text: string, link = 'ridepilot://home') =>
    call(r => r.postAlert(channel, title, text, link), bool),
  /** Pushes text through the REAL native pipeline (parse → evaluate → alert → inbox). */
  simulateOffer: (p: PlatformId, text: string) => call(r => r.simulateOffer(p, text), s => s),
  saveToDownloads: (name: string, mime: string, content: string) =>
    call(r => r.saveToDownloads(name, mime, content), s => s),
  pickTextFile: () =>
    call(
      async r => {
        const t = await r.pickTextFile();
        return t === null ? '\u0000cancelled' : t;
      },
      s => (s === '\u0000cancelled' ? null : s),
    ),
  haptic: (kind: 'tick' | 'select' | 'success' | 'error') => {
    try {
      raw?.haptic(kind);
    } catch {
      /* haptics are decorative */
    }
  },
};

export type NativeEvent = 'ridepilot:inbox' | 'ridepilot:health';
export function onNativeEvent(name: NativeEvent, cb: () => void): () => void {
  const sub = DeviceEventEmitter.addListener(name, cb);
  return () => sub.remove();
}
