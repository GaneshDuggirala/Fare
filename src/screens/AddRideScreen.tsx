import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Chip, Field, KV, NumberField, Screen, Segmented, T, haptic } from '../design';
import { calculateProfitability } from '../domain/calc';
import { PLATFORMS } from '../domain/defaults';
import { addDays, formatRupees, startOfDay } from '../domain/format';
import { ExpenseCategory, PLATFORM_IDS, PlatformId } from '../domain/types';
import { useCalcFor } from '../hooks/engine';
import { RootStackParamList } from '../navigation/types';
import { blankRide, useData } from '../state/dataStore';
import { useUi } from '../state/uiStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function AddRideScreen() {
  const nav = useNavigation<Nav>();
  const addRide = useData(s => s.addRide);
  const toast = useUi(s => s.toast);
  const [platform, setPlatform] = useState<PlatformId>('rapido');
  const [fare, setFare] = useState<number | null>(null);
  const [pickupKm, setPickupKm] = useState<number | null>(null);
  const [tripKm, setTripKm] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [tip, setTip] = useState<number | null>(0);
  const [when, setWhen] = useState<'now' | 'yesterday'>('now');
  const [note, setNote] = useState('');
  const calc = useCalcFor(platform);
  const preview = useMemo(
    () => calculateProfitability({ fare, pickupDistanceKm: pickupKm, pickupEtaMin: null, tripDistanceKm: tripKm ?? (pickupKm === null ? null : 0), tripDurationMin: minutes }, calc),
    [fare, pickupKm, tripKm, minutes, calc],
  );
  const valid = fare !== null && fare > 0;

  const save = () => {
    if (fare === null) return;
    const at = when === 'now' ? Date.now() : addDays(startOfDay(Date.now()), -1) + 12 * 3600000;
    addRide(blankRide({ platform, fare, at, pickupKm, tripKm, durationMin: minutes ?? preview.totalMin, tip: tip ?? 0, note: note.trim(), fuelCost: preview.fuelCost ?? 0, maintenance: preview.maintenance ?? 0, platformDeduction: preview.platformDeduction ?? 0 }));
    haptic('success');
    toast('success', 'Ride added');
    nav.goBack();
  };

  return (
    <Screen back testID="screen-add-ride" kicker="Manual entry" title="Add a ride" footer={<Button testID="addride-save" label="Save ride" disabled={!valid} onPress={save} />}>
      <T v="label" color="muted" style={{ marginBottom: 8 }}>Platform</T>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
        {PLATFORM_IDS.map(id => <Chip key={id} testID={`addride-p-${id}`} label={PLATFORMS[id].name} selected={platform === id} onPress={() => setPlatform(id)} />)}
      </View>
      <NumberField testID="addride-fare" label="Fare / payout" prefix="₹" value={fare} onChange={setFare} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><NumberField testID="addride-pickup" label="Pickup" suffix="km" allowEmpty value={pickupKm} onChange={setPickupKm} /></View>
        <View style={{ flex: 1 }}><NumberField testID="addride-trip" label="Trip" suffix="km" allowEmpty value={tripKm} onChange={setTripKm} /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><NumberField testID="addride-min" label="Duration" suffix="min" allowEmpty value={minutes} onChange={setMinutes} /></View>
        <View style={{ flex: 1 }}><NumberField testID="addride-tip" label="Tip" prefix="₹" allowEmpty value={tip} onChange={setTip} /></View>
      </View>
      <T v="label" color="muted" style={{ marginBottom: 8 }}>When</T>
      <View style={{ marginBottom: 20 }}>
        <Segmented testID="addride-when" value={when} onChange={setWhen} options={[{ value: 'now', label: 'Just now' }, { value: 'yesterday', label: 'Yesterday' }]} />
      </View>
      <Field testID="addride-note" label="Note (optional)" value={note} onChangeText={setNote} maxLength={120} />
      <T v="label" color="muted" style={{ marginTop: 4 }}>Estimated costs</T>
      <KV k="Fuel + maintenance" v={preview.vehicleCost === null ? 'Add distance to estimate' : formatRupees(preview.vehicleCost, 2)} />
      <KV k="Estimated net" v={preview.netEarnings === null ? '—' : formatRupees(preview.netEarnings, 2)} strong />
    </Screen>
  );
}

const CATS: ExpenseCategory[] = ['fuel', 'maintenance', 'toll', 'parking', 'other'];

export function AddExpenseScreen() {
  const nav = useNavigation<Nav>();
  const add = useData(s => s.addExpense);
  const toast = useUi(s => s.toast);
  const [cat, setCat] = useState<ExpenseCategory>('fuel');
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  return (
    <Screen
      back
      testID="screen-add-expense"
      kicker="Logged expenses"
      title="Log an expense"
      footer={
        <Button
          testID="expense-save"
          label="Save expense"
          disabled={!amount || amount <= 0}
          onPress={() => {
            add({ at: Date.now(), category: cat, amount: amount ?? 0, note: note.trim() });
            haptic('success');
            toast('success', 'Expense saved');
            nav.goBack();
          }}
        />
      }>
      <T v="label" color="muted" style={{ marginBottom: 8 }}>Category</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {CATS.map(c2 => <Chip key={c2} testID={`expense-c-${c2}`} label={c2} selected={cat === c2} onPress={() => setCat(c2)} />)}
      </View>
      <NumberField testID="expense-amount" label="Amount" prefix="₹" value={amount} onChange={setAmount} />
      <Field testID="expense-note" label="Note (optional)" value={note} onChangeText={setNote} maxLength={80} />
      <T v="small" color="muted">Logged expenses are shown in Earnings. Use them instead of estimates in App settings → Expense mode.</T>
    </Screen>
  );
}
