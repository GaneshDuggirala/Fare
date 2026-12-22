import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInRight, FadeOutLeft } from 'react-native-reanimated';
import { Banner, Button, Chip, Field, NumberField, PlatformMark, ProgressBar, Screen, StatusDot, T, Toggle, haptic, useBackHandler, useTheme } from '../../design';
import { LogoMark } from '../../design/Logo';
import { FUEL_LABEL, PLATFORMS, VEHICLE_PRESETS } from '../../domain/defaults';
import { PLATFORM_IDS, VehicleType } from '../../domain/types';
import { pushConfig, useIntegration } from '../../hooks/integration';
import { Native } from '../../native/RidePilotNative';
import { useSettings } from '../../state/settingsStore';
import { requestPostNotifications } from '../PermissionsScreen';

const STEPS = ['Welcome', 'How it works', 'You', 'Vehicle', 'Platforms', 'Your rules', 'Permissions', 'Connect', 'Ready'] as const;

export function OnboardingScreen() {
  const { reduceMotion } = useTheme();
  const [i, setI] = useState(0);
  const s = useSettings();
  const integ = useIntegration();
  const last = i === STEPS.length - 1;

  const next = () => { haptic('select'); setI(x => Math.min(STEPS.length - 1, x + 1)); };
  const back = () => setI(x => Math.max(0, x - 1));
  useBackHandler(() => { if (i > 0) { back(); return true; } return false; });

  const finish = async () => {
    haptic('success');
    s.setConsent(Date.now());
    await pushConfig();
    s.setOnboarded(true);
  };

  const p = integ.permissions;
  let body: React.ReactNode = null;
  let valid = true;

  switch (i) {
    case 0:
      body = (
        <View style={{ gap: 24, paddingTop: 24 }}>
          <LogoMark size={96} />
          <T v="display">RidePilot</T>
          <T v="body" color="muted">Know which ride is worth taking before you take it. Built for Rapido, Uber and Ola drivers. Private by design: everything stays on your phone.</T>
        </View>
      );
      break;
    case 1:
      body = (
        <View style={{ gap: 16 }}>
          {[['01', 'It reads each offer', 'From the driver apps\' notifications (and the offer screen, if you allow it).'], ['02', 'It scores it for you', 'Fare, ₹/km, ₹/hour, pickup distance and net profit against rules you set.'], ['03', 'You stay in control', 'Get Go / Review / Skip with reasons. Optionally let RidePilot tap the Accept button for you when the fare is at least your minimum. Off by default.']].map(([n, t, d]) => (
            <View key={n} style={{ flexDirection: 'row', gap: 16 }}>
              <T v="label" color="accent">{n}</T>
              <View style={{ flex: 1 }}><T v="h3">{t}</T><T v="small" color="muted">{d}</T></View>
            </View>
          ))}
        </View>
      );
      break;
    case 2:
      valid = s.driver.dailyTarget > 0;
      body = (
        <View>
          <Field testID="ob-name" label="Your name (optional)" value={s.driver.name} onChangeText={t => s.setDriver({ name: t })} maxLength={40} />
          <Field testID="ob-city" label="City (optional)" value={s.driver.city} onChangeText={t => s.setDriver({ city: t })} maxLength={40} />
          <NumberField testID="ob-target" label="Daily earnings target (net)" prefix="₹" min={1} value={s.driver.dailyTarget} onChange={v => v !== null && s.setDriver({ dailyTarget: v })} />
        </View>
      );
      break;
    case 3: {
      const v = s.vehicle;
      valid = v.mileage > 0 && v.fuelPrice > 0;
      body = (
        <View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
            {(Object.keys(VEHICLE_PRESETS) as VehicleType[]).map(t => <Chip key={t} testID={`ob-veh-${t}`} label={VEHICLE_PRESETS[t].label} selected={v.type === t} onPress={() => { const pr = VEHICLE_PRESETS[t]; s.setVehicle({ type: t, fuelType: pr.fuelType, mileage: pr.mileage, maintenancePerKm: pr.maintenancePerKm }); }} />)}
          </View>
          <NumberField testID="ob-mileage" label="Mileage" suffix={FUEL_LABEL[v.fuelType].unit} min={1} value={v.mileage} onChange={x => x !== null && s.setVehicle({ mileage: x })} />
          <NumberField testID="ob-fuel" label="Fuel price" prefix="₹" suffix={FUEL_LABEL[v.fuelType].priceUnit.replace('₹', '')} min={1} value={v.fuelPrice} onChange={x => x !== null && s.setVehicle({ fuelPrice: x })} />
          <T v="caption" color="dim">Starting values are typical for your vehicle. Adjust to your own.</T>
        </View>
      );
      break;
    }
    case 4:
      valid = PLATFORM_IDS.some(id => s.platforms[id].enabled);
      body = (
        <View style={{ gap: 4 }}>
          <T v="small" color="muted" style={{ marginBottom: 8 }}>Choose the apps you drive for. You can change this any time.</T>
          {PLATFORM_IDS.map(id => (
            <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <PlatformMark id={id} size={32} />
              <View style={{ flex: 1 }}><Toggle testID={`ob-plat-${id}`} label={PLATFORMS[id].name} sub={PLATFORMS[id].appName} value={s.platforms[id].enabled} onChange={v => s.setPlatform(id, { enabled: v })} /></View>
            </View>
          ))}
          {!valid ? <Banner kind="warn" title="Pick at least one platform" /> : null}
        </View>
      );
      break;
    case 5: {
      const g = s.filters.global;
      body = (
        <View>
          <T v="small" color="muted" style={{ marginBottom: 12 }}>Start simple. Refine anytime in Smart filters. Leave a box empty to ignore it.</T>
          <NumberField testID="ob-minfare" label="Minimum fare" prefix="₹" allowEmpty value={g.minFare} onChange={v => s.setGlobalThreshold('minFare', v)} />
          <NumberField testID="ob-minperkm" label="Minimum earnings per km" prefix="₹" suffix="/km" allowEmpty value={g.minPerKm} onChange={v => s.setGlobalThreshold('minPerKm', v)} />
          <NumberField testID="ob-maxpickup" label="Maximum pickup distance" suffix="km" allowEmpty value={g.maxPickupKm} onChange={v => s.setGlobalThreshold('maxPickupKm', v)} />
        </View>
      );
      break;
    }
    case 6:
      body = (
        <View style={{ gap: 12 }}>
          <T v="body" color="muted">RidePilot needs two permissions to see offers. It reads only Rapido, Uber and Ola driver apps and uploads nothing.</T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="bodyStrong">Notification access</T><StatusDot state={p?.notificationListener ? 'ok' : 'warn'} label={p?.notificationListener ? 'On' : 'Not yet'} /></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="bodyStrong">Show alerts</T><StatusDot state={p?.postNotifications ? 'ok' : 'warn'} label={p?.postNotifications ? 'On' : 'Not yet'} /></View>
          <Button testID="ob-grant-alerts" label="Allow alerts" variant="secondary" disabled={!!p?.postNotifications} onPress={async () => { await requestPostNotifications(); await integ.refresh(); }} />
          <Button testID="ob-grant-nls" label="Turn on notification access" variant="primary" onPress={() => Native.openSettings('notificationListener')} />
          {p?.needsRestrictedSettingsStep ? <Banner kind="info" title="Switch greyed out?" body="Installed from a file? Open Android app settings for RidePilot, tap ⋮ and choose “Allow restricted settings”." action={<Button testID="ob-restricted" label="Open app settings" small full={false} variant="ghost" onPress={() => Native.openSettings('appDetails')} />} /> : null}
          <T v="caption" color="dim">Optional screen reading and auto-accept are in Permissions and Platforms later.</T>
        </View>
      );
      break;
    case 7:
      body = (
        <View style={{ gap: 12 }}>
          <T v="body" color="muted">Open each driver app and go online. RidePilot shows what it can see.</T>
          {PLATFORM_IDS.filter(id => s.platforms[id].enabled).map(id => {
            const info = integ.platforms.find(x => x.id === id);
            const h = integ.health?.platforms[id];
            return (
              <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                <PlatformMark id={id} size={28} />
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{PLATFORMS[id].name}</T>
                  <T v="caption" color="muted">{info ? (info.installed ? (h && h.lastSeenAt > 0 ? 'Activity seen' : 'Installed, waiting for activity') : 'App not installed on this phone') : 'Checking…'}</T>
                </View>
                {info?.installed ? <Button testID={`ob-open-${id}`} label="Open" small full={false} variant="ghost" onPress={() => Native.launchPlatformApp(id)} /> : null}
              </View>
            );
          })}
          <Button testID="ob-refresh" label="Refresh status" variant="ghost" onPress={integ.refresh} />
          <T v="caption" color="dim">You can finish now and connect later. Nothing is lost.</T>
        </View>
      );
      break;
    default:
      body = (
        <View style={{ gap: 12 }}>
          <T v="body" color="muted">You are set. Here is what RidePilot will do:</T>
          {[`Watch ${PLATFORM_IDS.filter(id => s.platforms[id].enabled).map(id => PLATFORMS[id].name).join(', ')}`, `Judge offers by your rules${s.filters.global.minFare ? ` (fare ≥ ₹${s.filters.global.minFare})` : ''}`, `Track progress to ₹${s.driver.dailyTarget}/day`, 'Tap Accept for you on a platform only if you switch on auto-accept there'].map(t => <View key={t} style={{ flexDirection: 'row', gap: 8 }}><T v="body" color="accent">•</T><View style={{ flex: 1 }}><T v="body">{t}</T></View></View>)}
        </View>
      );
  }

  return (
    <Screen
      testID="screen-onboarding"
      kicker={`Step ${i + 1} of ${STEPS.length}`}
      title={STEPS[i]}
      footer={
        <View style={{ gap: 8 }}>
          <ProgressBar value={(i + 1) / STEPS.length} height={3} />
          <Button testID={last ? 'ob-finish' : 'ob-next'} label={last ? 'Start using RidePilot' : i === 0 ? 'Get started' : i === 7 ? 'Continue' : 'Next'} disabled={!valid} onPress={last ? finish : next} />
          {i > 0 ? <Button testID="ob-back" label="Back" variant="ghost" onPress={back} /> : null}
          {i === 6 || i === 7 ? <Button testID="ob-skip" label="Skip for now" variant="ghost" onPress={next} /> : null}
        </View>
      }>
      <Animated.View key={i} entering={reduceMotion ? undefined : FadeInRight.duration(260)} exiting={reduceMotion ? undefined : FadeOutLeft.duration(120)}>
        {body}
      </Animated.View>
    </Screen>
  );
}
