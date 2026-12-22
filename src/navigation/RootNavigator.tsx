import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DefaultTheme, LinkingOptions, NavigationContainer } from '@react-navigation/native';
import { useTheme } from '../design';
import { useSettings } from '../state/settingsStore';
import { TabBar } from './TabBar';
import { RootStackParamList, TabParamList } from './types';
import { OnboardingScreen } from '../screens/onboarding/OnboardingScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { OffersScreen } from '../screens/OffersScreen';
import { EarningsScreen } from '../screens/EarningsScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { OfferDetailScreen } from '../screens/OfferDetailScreen';
import { RideDetailScreen } from '../screens/RideDetailScreen';
import { AddRideScreen, AddExpenseScreen } from '../screens/AddRideScreen';
import { SmartFiltersScreen } from '../screens/SmartFiltersScreen';
import { RuleEditorScreen } from '../screens/RuleEditorScreen';
import { PlatformsScreen, PlatformDetailScreen } from '../screens/PlatformScreens';
import { PermissionsScreen } from '../screens/PermissionsScreen';
import { VehicleSettingsScreen } from '../screens/VehicleSettingsScreen';
import { NotificationSettingsScreen } from '../screens/NotificationSettingsScreen';
import { ProfileEditScreen, AppSettingsScreen } from '../screens/SettingsScreens';
import { PrivacyScreen, DataManagementScreen } from '../screens/DataScreens';
import { HelpScreen, AboutScreen } from '../screens/InfoScreens';
import { DetectionLabScreen } from '../screens/DetectionLabScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

function Tabs() {
  return (
    <Tab.Navigator tabBar={p => <TabBar {...p} />} screenOptions={{ headerShown: false, animation: 'shift' }}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Offers" component={OffersScreen} />
      <Tab.Screen name="Earnings" component={EarningsScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['ridepilot://'],
  config: { screens: { OfferDetail: 'offer/:id', Main: { screens: { Home: 'home', Offers: 'offers', Earnings: 'earnings', History: 'history', Profile: 'profile' } } } },
};

export function RootNavigator() {
  const { c } = useTheme();
  const onboarded = useSettings(s => s.onboarded);
  const theme = { ...DefaultTheme, dark: c.mode === 'dark', colors: { ...DefaultTheme.colors, background: c.bg, card: c.bg, text: c.text, border: c.line, primary: c.accent } };
  return (
    <NavigationContainer theme={theme} linking={onboarded ? linking : undefined}>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: c.bg } }}>
        {!onboarded ? (
          <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ animation: 'fade' }} />
        ) : (
          <>
            <Stack.Screen name="Main" component={Tabs} options={{ animation: 'fade' }} />
            <Stack.Screen name="OfferDetail" component={OfferDetailScreen} />
            <Stack.Screen name="RideDetail" component={RideDetailScreen} />
            <Stack.Screen name="AddRide" component={AddRideScreen} options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="AddExpense" component={AddExpenseScreen} options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="SmartFilters" component={SmartFiltersScreen} />
            <Stack.Screen name="RuleEditor" component={RuleEditorScreen} options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="Platforms" component={PlatformsScreen} />
            <Stack.Screen name="PlatformDetail" component={PlatformDetailScreen} />
            <Stack.Screen name="Permissions" component={PermissionsScreen} />
            <Stack.Screen name="VehicleSettings" component={VehicleSettingsScreen} />
            <Stack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
            <Stack.Screen name="ProfileEdit" component={ProfileEditScreen} />
            <Stack.Screen name="AppSettings" component={AppSettingsScreen} />
            <Stack.Screen name="Privacy" component={PrivacyScreen} />
            <Stack.Screen name="DataManagement" component={DataManagementScreen} />
            <Stack.Screen name="Help" component={HelpScreen} />
            <Stack.Screen name="About" component={AboutScreen} />
            <Stack.Screen name="DetectionLab" component={DetectionLabScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
