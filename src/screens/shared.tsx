import React, { useCallback, useState } from 'react';
import { Native } from '../native/RidePilotNative';
import { importInbox, platformStatus, IntegrationState } from '../hooks/integration';
import { StatusDot } from '../design';
import { useSettings } from '../state/settingsStore';
import { useUi } from '../state/uiStore';
import { PlatformId } from '../domain/types';
import { nextSimulation } from '../domain/mockOffers';
import { PLATFORMS } from '../domain/defaults';

export function useSimulate() {
  const toast = useUi(s => s.toast);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (platform: PlatformId) => {
      setBusy(true);
      const r = await Native.simulateOffer(platform, nextSimulation(platform));
      if (r.ok) {
        await importInbox();
        toast('info', `Simulated ${PLATFORMS[platform].name} offer added`);
      } else {
        toast('error', r.error);
      }
      setBusy(false);
    },
    [toast],
  );
  return { run, busy };
}

export function PlatformStatusDot({ id, integ }: { id: PlatformId; integ: IntegrationState }) {
  const enabled = useSettings(s => s.platforms[id].enabled && s.prefs.onDuty);
  const screen = useSettings(s => s.prefs.screenReading);
  const st = platformStatus(id, enabled, integ, screen);
  const state = st.status === 'listening' ? 'ok' : st.status === 'waiting' ? 'ok' : st.status === 'degraded' ? 'error' : st.status === 'paused' || st.status === 'not_installed' ? 'off' : 'warn';
  return <StatusDot state={state} label={st.label} />;
}
