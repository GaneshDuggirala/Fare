import { NavigatorScreenParams } from '@react-navigation/native';
import { PlatformId } from '../domain/types';

export type TabParamList = { Home: undefined; Offers: undefined; Earnings: undefined; History: undefined; Profile: undefined };

export type RootStackParamList = {
  Onboarding: undefined;
  Main: NavigatorScreenParams<TabParamList> | undefined;
  OfferDetail: { id: string };
  RideDetail: { id: string };
  AddRide: { offerId?: string } | undefined;
  AddExpense: undefined;
  SmartFilters: undefined;
  RuleEditor: { id?: string } | undefined;
  Platforms: undefined;
  PlatformDetail: { id: PlatformId };
  Permissions: undefined;
  VehicleSettings: undefined;
  NotificationSettings: undefined;
  ProfileEdit: undefined;
  AppSettings: undefined;
  Privacy: undefined;
  DataManagement: undefined;
  Help: undefined;
  About: undefined;
  DetectionLab: undefined;
};

declare global {
   
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
