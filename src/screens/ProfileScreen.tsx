import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Row, Screen, Section, StatusDot, T, Toggle } from '../design';
import { LogoMark } from '../design/Logo';
import { formatRupees } from '../domain/format';
import { useIntegration } from '../hooks/integration';
import { RootStackParamList } from '../navigation/types';
import { useSettings } from '../state/settingsStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function ProfileScreen() {
  const nav = useNavigation<Nav>();
  const driver = useSettings(s => s.driver);
  const onDuty = useSettings(s => s.prefs.onDuty);
  const setPrefs = useSettings(s => s.setPrefs);
  const vehicle = useSettings(s => s.vehicle);
  const integ = useIntegration();
  const permsOk = !!integ.permissions?.notificationListener;
  return (
    <Screen tabScreen testID="screen-profile" kicker="Account" title="You">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 12 }}>
        <LogoMark size={44} />
        <View style={{ flex: 1 }}>
          <T v="h3">{driver.name || 'Driver'}</T>
          <T v="small" color="muted">{driver.city || 'City not set'} · target {formatRupees(driver.dailyTarget)}/day</T>
        </View>
      </View>
      <Toggle testID="profile-duty" label="On duty" sub={onDuty ? 'RidePilot is watching your platforms' : 'Paused: no detection or alerts'} value={onDuty} onChange={v => setPrefs({ onDuty: v })} />

      <Section index="01" title="Rules & costs">
        <Row testID="row-filters" icon="sliders" label="Smart filters" sub="Fare, ₹/km, pickup, custom rules" onPress={() => nav.navigate('SmartFilters')} />
        <Row testID="row-vehicle" icon="bike" label="Vehicle" value={vehicle.type} sub="Mileage, fuel price, wear" onPress={() => nav.navigate('VehicleSettings')} />
        <Row testID="row-profile-edit" icon="profile" label="Driver profile" sub="Name, city, targets" onPress={() => nav.navigate('ProfileEdit')} last />
      </Section>
      <Section index="02" title="Connections">
        <Row testID="row-platforms" icon="link" label="Platforms" sub="Rapido, Uber, Ola, auto-accept" onPress={() => nav.navigate('Platforms')} />
        <Row testID="row-permissions" icon="shield" label="Permissions" right={<StatusDot state={permsOk ? 'ok' : 'warn'} label={permsOk ? 'Ready' : 'Setup needed'} />} onPress={() => nav.navigate('Permissions')} />
        <Row testID="row-notifications" icon="bell" label="Notifications" sub="Alerts and quiet mode" onPress={() => nav.navigate('NotificationSettings')} last />
      </Section>
      <Section index="03" title="App">
        <Row testID="row-settings" icon="sliders" label="App settings" sub="Theme, haptics, analytics" onPress={() => nav.navigate('AppSettings')} />
        <Row testID="row-data" icon="download" label="App data" sub="Backup, import, delete" onPress={() => nav.navigate('DataManagement')} />
        <Row testID="row-privacy" icon="lock" label="Privacy" onPress={() => nav.navigate('Privacy')} />
        <Row testID="row-lab" icon="flask" label="Detection Lab" sub="Test the parser" onPress={() => nav.navigate('DetectionLab')} />
        <Row testID="row-help" icon="help" label="Help" onPress={() => nav.navigate('Help')} />
        <Row testID="row-about" icon="info" label="About" value="v1.0.0" onPress={() => nav.navigate('About')} last />
      </Section>
    </Screen>
  );
}
