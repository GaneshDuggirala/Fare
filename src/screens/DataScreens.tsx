import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, KV, Screen, Section, T, useConfirm } from '../design';
import { createBackup, mergeById, parseBackup, ridesToCsv } from '../domain/backup';
import { migrateState } from '../domain/migrations';
import { Native } from '../native/RidePilotNative';
import { useData } from '../state/dataStore';
import { useSettings, settingsSnapshot } from '../state/settingsStore';
import { storageInfo } from '../state/storage';
import { useUi } from '../state/uiStore';
import { pushConfig } from '../hooks/integration';

export function PrivacyScreen() {
  const info = storageInfo();
  const rides = useData(s => s.rides.length);
  const offers = useData(s => s.offers.length);
  return (
    <Screen back testID="screen-privacy" kicker="Your data" title="Privacy">
      <Banner kind="success" title="Everything stays on this phone" body="RidePilot has no account, no server and no analytics. The release app does not even request internet permission." />
      <Section index="01" title="What is stored">
        <KV k="Saved rides" v={String(rides)} />
        <KV k="Detected offers" v={String(offers)} />
        <KV k="Encrypted at rest" v={info.encrypted ? 'Yes' : 'No (unavailable here)'} />
        <KV k="Key in secure hardware" v={info.hardwareProtected ? 'Yes' : 'Software keystore'} />
      </Section>
      <Section index="02" title="What RidePilot reads">
        {['Notifications from Rapido Captain, Uber Driver and Ola Driver only. All other apps are ignored.', 'If you turn on screen reading, the visible text of those three apps only. Never passwords, messages or other apps.', 'Offer text is parsed to numbers and places. Raw text is kept only if you enable Detection Lab, and only on this phone.'].map(t => <View key={t} style={{ flexDirection: 'row', gap: 8, paddingVertical: 5 }}><T v="body" color="accent">•</T><View style={{ flex: 1 }}><T v="small" color="muted">{t}</T></View></View>)}
      </Section>
      <Section index="03" title="Control">
        <T v="small" color="muted">Export, import or delete everything under App data. Uninstalling the app also removes it all.</T>
      </Section>
    </Screen>
  );
}

export function DataManagementScreen() {
  const rides = useData(s => s.rides);
  const expenses = useData(s => s.expenses);
  const offers = useData(s => s.offers.length);
  const toast = useUi(s => s.toast);
  const { ask, node } = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const stamp = () => new Date().toISOString().slice(0, 10);

  const save = async (name: string, mime: string, text: string, what: string) => {
    setBusy(what);
    const r = await Native.saveToDownloads(name, mime, text);
    setBusy(null);
    toast(r.ok ? 'success' : 'error', r.ok ? `Saved ${name} to Downloads` : r.error);
  };
  const exportJson = () => save(`ridepilot-backup-${stamp()}.json`, 'application/json', JSON.stringify(createBackup(settingsSnapshot(), { rides, expenses }), null, 2), 'json');
  const exportCsv = () => save(`ridepilot-rides-${stamp()}.csv`, 'text/csv', ridesToCsv(rides), 'csv');

  const doImport = async (mode: 'merge' | 'replace') => {
    setBusy('import');
    const f = await Native.pickTextFile();
    setBusy(null);
    if (!f.ok) { toast('error', f.error); return; }
    if (f.value === null) return;
    const p = parseBackup(f.value);
    if (!p.ok) { toast('error', p.error); return; }
    const d = useData.getState();
    if (mode === 'replace') d.replaceData({ rides: p.rides, expenses: p.expenses });
    else d.replaceData({ rides: mergeById(d.rides, p.rides), expenses: mergeById(d.expenses, p.expenses) });
    const s = p.backup.settings as Record<string, unknown> | undefined;
    if (mode === 'replace' && s && typeof s === 'object') {
      const migrated = migrateState(s, p.backup.schema) as never;
      useSettings.getState().replaceAll(migrated);
      void pushConfig();
    }
    toast('success', `Imported ${p.rides.length} rides and ${p.expenses.length} expenses`);
  };

  return (
    <Screen back testID="screen-data" kicker="Backup" title="App data">
      {node}
      <Section index="01" title="Export">
        <KV k="Rides" v={String(rides.length)} />
        <KV k="Expenses" v={String(expenses.length)} />
        <View style={{ gap: 8, marginTop: 12 }}>
          <Button testID="data-export-json" label="Full backup (JSON)" icon="download" loading={busy === 'json'} onPress={exportJson} />
          <Button testID="data-export-csv" label="Rides spreadsheet (CSV)" icon="file" variant="secondary" loading={busy === 'csv'} disabled={rides.length === 0} onPress={exportCsv} />
        </View>
        <T v="caption" color="dim" style={{ marginTop: 8 }}>Files are saved in your Downloads folder. A backup includes your settings, rides and expenses.</T>
      </Section>
      <Section index="02" title="Import">
        <View style={{ gap: 8 }}>
          <Button testID="data-import-merge" label="Import and merge" icon="upload" variant="secondary" loading={busy === 'import'} onPress={() => doImport('merge')} />
          <Button testID="data-import-replace" label="Import and replace everything" icon="upload" variant="ghost" onPress={() => ask({ title: 'Replace all data?', body: 'Your current rides, expenses and settings are replaced by the backup file.', confirmLabel: 'Choose file', danger: true }, () => void doImport('replace'))} />
        </View>
      </Section>
      <Section index="03" title="Delete">
        <View style={{ gap: 8 }}>
          <Button testID="data-clear-offers" label={`Clear detected offers (${offers})`} variant="secondary" icon="trash" disabled={offers === 0} onPress={() => ask({ title: 'Clear detected offers?', body: 'Saved rides and history are kept.', confirmLabel: 'Clear' }, () => { useData.getState().clearOffers(); toast('success', 'Offers cleared'); })} />
          <Button testID="data-wipe" label="Delete all my data" variant="danger" icon="trash" onPress={() => ask({ title: 'Delete everything?', body: 'Rides, expenses, offers and settings are erased and RidePilot returns to first-run setup. This cannot be undone. Export a backup first if unsure.', confirmLabel: 'Delete everything', danger: true }, () => { useData.getState().wipe(); useSettings.getState().resetAll(); void Native.resetHealth(); void Native.clearCaptures(); void pushConfig(); toast('success', 'All data deleted'); })} />
        </View>
      </Section>
    </Screen>
  );
}
