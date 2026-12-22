import React from 'react';
import { View } from 'react-native';
import { Banner, Toggle, T, useConfirm } from '../design';
import { PLATFORMS } from '../domain/defaults';
import { PlatformId } from '../domain/types';
import { Native } from '../native/RidePilotNative';
import { useSettings } from '../state/settingsStore';
import { useUi } from '../state/uiStore';

/** Reads the (possibly missing, for older saved settings) per-platform auto-accept flag. */
export const useAutoAccept = (id: PlatformId) => useSettings(s => !!s.prefs.autoAccept?.[id]);

/**
 * Per-platform auto-accept switch. When on, RidePilot taps the driver app's own "Accept" button for an offer
 * that passes EVERY rule the driver set (verdict "Go"). Off by default, explicit consent, one tap per offer.
 */
export function AutoAcceptControl({ id, testID }: { id: PlatformId; testID?: string }) {
  const on = useAutoAccept(id);
  const prefs = useSettings(s => s.prefs);
  const setPrefs = useSettings(s => s.setPrefs);
  const toast = useUi(s => s.toast);
  const { ask, node } = useConfirm();
  const name = PLATFORMS[id].name;

  const apply = (v: boolean) => {
    const next = { ...(prefs.autoAccept ?? { rapido: false, uber: false, ola: false }), [id]: v };
    setPrefs(v ? { autoAccept: next, screenReading: true } : { autoAccept: next });
    if (v) {
      toast('success', `Auto-accept on for ${name}`);
      void Native.permissions().then(p => {
        if (p.ok && !p.value.accessibility) {
          toast('info', 'Turn on RidePilot in Accessibility settings to finish');
          void Native.openSettings('accessibility');
        }
      });
    } else {
      toast('info', `Auto-accept off for ${name}`);
    }
  };

  return (
    <View>
      {node}
      <Toggle
        testID={testID ?? `auto-accept-${id}`}
        label={`Auto-accept on ${name}`}
        sub="Taps Accept for offers that pass every rule you set"
        value={on}
        onChange={v =>
          v
            ? ask(
                {
                  title: `Auto-accept ${name} offers?`,
                  body: `RidePilot will tap Accept inside the ${PLATFORMS[id].appName} app, but only for offers whose verdict is Go: every required and preferred rule you set passes and nothing is unknown. It acts once per offer and you get a notification each time.\n\nThis needs the Accessibility permission. ${name}'s terms may not allow automation and your account could be restricted. This is your decision and your risk. Switch it off any time.`,
                  confirmLabel: 'I understand, turn on',
                },
                () => apply(true),
              )
            : apply(false)
        }
      />
      {on && !prefs.screenReading ? <Banner kind="warn" title="Screen reading is off" body="Auto-accept needs screen reading. Turn it on under Permissions." /> : null}
      {on ? <T v="caption" color="dim" style={{ marginBottom: 8 }}>Tip: set strict rules first. Auto-accept never taps on Review or Skip offers.</T> : null}
    </View>
  );
}
