import React from 'react';
import { View } from 'react-native';
import { Banner, Chip, KV, NumberField, Screen, Section, T } from '../design';
import { FUEL_LABEL, VEHICLE_PRESETS } from '../domain/defaults';
import { formatRupees } from '../domain/format';
import { FuelType, VehicleType } from '../domain/types';
import { useSettings } from '../state/settingsStore';

export function VehicleSettingsScreen() {
  const v = useSettings(s => s.vehicle);
  const set = useSettings(s => s.setVehicle);
  const fuel = FUEL_LABEL[v.fuelType];
  const perKm = (v.mileage > 0 ? v.fuelPrice / v.mileage : 0) + v.maintenancePerKm;

  const pickType = (t: VehicleType) => {
    const p = VEHICLE_PRESETS[t];
    set({ type: t, fuelType: p.fuelType, mileage: p.mileage, maintenancePerKm: p.maintenancePerKm });
  };

  return (
    <Screen back testID="screen-vehicle" kicker="Costs" title="Vehicle">
      <T v="small" color="muted" style={{ marginBottom: 16 }}>Used to estimate fuel and wear for every offer and ride. These are estimates from your numbers, not measured costs.</T>
      <T v="label" color="muted" style={{ marginBottom: 8 }}>Type</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {(Object.keys(VEHICLE_PRESETS) as VehicleType[]).map(t => <Chip key={t} testID={`veh-${t}`} label={VEHICLE_PRESETS[t].label} selected={v.type === t} onPress={() => pickType(t)} />)}
      </View>
      <T v="label" color="muted" style={{ marginBottom: 8 }}>Fuel</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {(Object.keys(FUEL_LABEL) as FuelType[]).map(f => <Chip key={f} testID={`fuel-${f}`} label={FUEL_LABEL[f].label} selected={v.fuelType === f} onPress={() => set({ fuelType: f })} />)}
      </View>
      <NumberField testID="veh-mileage" label="Mileage" suffix={fuel.unit} min={1} max={200} value={v.mileage} onChange={x => x !== null && set({ mileage: x })} />
      <NumberField testID="veh-price" label="Fuel price" prefix="₹" suffix={fuel.priceUnit.replace('₹', '')} value={v.fuelPrice} onChange={x => x !== null && set({ fuelPrice: x })} />
      <NumberField testID="veh-maint" label="Maintenance per km" prefix="₹" suffix="/km" value={v.maintenancePerKm} onChange={x => x !== null && set({ maintenancePerKm: x })} hint="Tyres, service, wear. Typical bike: ₹0.5–1" />
      <Section index="01" title="Resulting cost">
        <KV k="Fuel per km" v={formatRupees(v.mileage > 0 ? v.fuelPrice / v.mileage : 0, 2)} />
        <KV k="Maintenance per km" v={formatRupees(v.maintenancePerKm, 2)} />
        <KV k="Total per km" v={formatRupees(perKm, 2)} strong />
        <KV k="A 10 km ride costs about" v={formatRupees(perKm * 10, 0)} />
      </Section>
      <Banner kind="info" title="Saved automatically" body="Changes apply to new offers immediately. Past rides keep the costs they were saved with." />
    </Screen>
  );
}
