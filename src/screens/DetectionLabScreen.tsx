import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Chip, EmptyState, Field, KV, Screen, Section, T, Toggle, useConfirm } from '../design';
import { PLATFORMS } from '../domain/defaults';
import { formatRupees, relativeTime } from '../domain/format';
import { PLATFORM_IDS, PlatformId } from '../domain/types';
import { importInbox } from '../hooks/integration';
import { Capture, Native, ParseResult } from '../native/RidePilotNative';
import { useSettings } from '../state/settingsStore';
import { useUi } from '../state/uiStore';
import { useSimulate } from './shared';

export function DetectionLabScreen() {
  const lab = useSettings(s => s.prefs.detectionLab);
  const setPrefs = useSettings(s => s.setPrefs);
  const toast = useUi(s => s.toast);
  const sim = useSimulate();
  const { ask, node } = useConfirm();
  const [captures, setCaptures] = useState<Capture[] | null>(null);
  const [platform, setPlatform] = useState<PlatformId>('rapido');
  const [text, setText] = useState('');
  const [result, setResult] = useState<ParseResult | null>(null);

  const load = useCallback(async () => {
    const r = await Native.captures();
    setCaptures(r.ok ? r.value : []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const parse = async () => {
    const r = await Native.parseText(platform, text);
    if (r.ok) setResult(r.value);
    else toast('error', r.error);
  };

  return (
    <Screen back testID="screen-lab" kicker="Diagnostics" title="Detection Lab">
      {node}
      <T v="small" color="muted" style={{ marginBottom: 12 }}>See exactly how RidePilot reads a driver app. Useful when an offer is missed, or after a driver-app update changes its layout.</T>

      <Section index="01" title="Capture unreadable screens">
        <Toggle testID="lab-toggle" label="Keep screens RidePilot could not read" sub="Stored only on this phone, max 40, never uploaded" value={lab} onChange={v => { setPrefs({ detectionLab: v }); if (!v) void Native.clearCaptures().then(load); }} />
        {lab ? <Banner kind="warn" title="Captures can contain places and amounts" body="Clear them when you are done." /> : null}
      </Section>

      <Section index="02" title="Try the parser">
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          {PLATFORM_IDS.map(id => <Chip key={id} testID={`lab-p-${id}`} label={PLATFORMS[id].name} selected={platform === id} onPress={() => setPlatform(id)} />)}
        </View>
        <Field testID="lab-text" label="Paste the offer text" value={text} onChangeText={setText} multiline placeholder={'New ride request\n₹142.50\nPickup 1.2 km\nTrip 6.8 km'} />
        <Button testID="lab-parse" label="Parse" icon="flask" disabled={!text.trim()} onPress={parse} />
        {result ? (
          <View style={{ marginTop: 12 }} testID="lab-result">
            {result.kind === 'offer' ? (
              <>
                <T v="bodyStrong" color="success">Read as an offer ({Math.round(result.offer.confidence * 100)}% confidence)</T>
                <KV k="Fare" v={result.offer.fare === null ? 'not found' : formatRupees(result.offer.fare, 2)} />
                <KV k="Pickup" v={result.offer.pickupDistanceKm === null ? 'not found' : `${result.offer.pickupDistanceKm} km`} />
                <KV k="Trip" v={result.offer.tripDistanceKm === null ? 'not found' : `${result.offer.tripDistanceKm} km`} />
                <KV k="Trip time" v={result.offer.tripDurationMin === null ? 'not found' : `${result.offer.tripDurationMin} min`} />
                <KV k="From" v={result.offer.pickupLocation ?? 'not found'} />
                <KV k="To" v={result.offer.destination ?? 'not found'} />
              </>
            ) : (
              <Banner kind="info" title={result.kind === 'withdrawn' ? 'Looks like a cancelled or expired request' : 'Not treated as an offer'} body={result.reason} />
            )}
          </View>
        ) : null}
      </Section>

      <Section index="03" title="Simulate">
        <T v="small" color="muted" style={{ marginBottom: 8 }}>Sends a clearly-labelled simulated offer through the real pipeline: parser, rules, alert and history.</T>
        <View style={{ gap: 8 }}>
          {PLATFORM_IDS.map(id => <Button key={id} testID={`lab-sim-${id}`} label={`Simulate ${PLATFORMS[id].name} offer`} variant="secondary" loading={sim.busy} onPress={() => sim.run(id)} />)}
          <Button testID="lab-import" label="Refresh offers from native inbox" variant="ghost" onPress={async () => { const n = await importInbox(); toast('info', n ? `Imported ${n} entries` : 'Nothing new'); }} />
        </View>
      </Section>

      <Section index="04" title={`Captured screens${captures ? ` (${captures.length})` : ''}`}>
        {captures === null ? null : captures.length === 0 ? (
          <EmptyState icon="list" title="Nothing captured" body={lab ? 'When RidePilot sees a driver-app screen it cannot read as an offer, it appears here.' : 'Turn the capture switch on to collect unreadable screens.'} />
        ) : (
          <>
            {captures.slice().reverse().map((c, i) => (
              <View key={`${c.at}-${i}`} style={{ paddingVertical: 10, gap: 4 }}>
                <T v="label" color="muted">{PLATFORMS[c.platform].name} · {c.source} · {relativeTime(c.at)}</T>
                <T v="caption" color="warn">{c.reason}</T>
                <T v="small">{c.text.slice(0, 400)}</T>
                <Button label="Try in parser" small full={false} variant="ghost" onPress={() => { setPlatform(c.platform); setText(c.text); setResult(null); }} />
              </View>
            ))}
            <Button testID="lab-clear" label="Clear captures" variant="danger" onPress={() => ask({ title: 'Clear captured screens?', body: 'They are deleted from this phone.', confirmLabel: 'Clear', danger: true }, () => void Native.clearCaptures().then(load))} />
          </>
        )}
      </Section>
    </Screen>
  );
}
