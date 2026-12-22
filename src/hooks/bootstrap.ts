import { useEffect } from 'react';
import { openStorage } from '../state/storage';
import { useData } from '../state/dataStore';
import { useSettings } from '../state/settingsStore';
import { useUi } from '../state/uiStore';

/** Opens the encrypted database, hydrates stores, then flips `ready`. */
export function useBootstrap(): boolean {
  const ready = useUi(s => s.ready);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await openStorage();
        await Promise.all([useSettings.persist.rehydrate(), useData.persist.rehydrate()]);
      } catch (e) {
        useUi.getState().toast('error', 'Could not read saved data. Starting fresh.');
      } finally {
        if (!cancelled) useUi.getState().setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return ready;
}
