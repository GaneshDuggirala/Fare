import { createMMKV, MMKV } from 'react-native-mmkv';
import { StateStorage } from 'zustand/middleware';
import { Native } from '../native/RidePilotNative';

/**
 * Encrypted local database. The key comes from the Android Keystore (see SecureKey.kt).
 * Nothing is ever sent anywhere: there is no backend, no analytics and no network permission in release.
 */
let db: MMKV | null = null;
let info: { encrypted: boolean; hardwareProtected: boolean } = { encrypted: false, hardwareProtected: false };

export async function openStorage(): Promise<void> {
  if (db) {
    return;
  }
  const k = await Native.storageKey();
  if (k.ok) {
    db = createMMKV({ id: 'ridepilot.db', encryptionKey: k.value.key });
    info = { encrypted: true, hardwareProtected: k.value.hardwareProtected };
  } else {
    // e.g. unit tests / non-Android: still works, just unencrypted.
    db = createMMKV({ id: 'ridepilot.db.plain' });
    info = { encrypted: false, hardwareProtected: false };
  }
}

export const storageInfo = () => info;

export function kv(): MMKV {
  if (!db) {
    db = createMMKV({ id: 'ridepilot.db.plain' });
  }
  return db;
}

export const zustandStorage: StateStorage = {
  getItem: name => kv().getString(name) ?? null,
  setItem: (name, value) => {
    kv().set(name, value);
  },
  removeItem: name => {
    kv().remove(name);
  },
};

export function wipeStorage(): void {
  kv().clearAll();
}
