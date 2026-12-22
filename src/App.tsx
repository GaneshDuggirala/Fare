import React from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, ToastHost, Skeleton, useTheme } from './design';
import { useBootstrap } from './hooks/bootstrap';
import { useNativeSync } from './hooks/integration';
import { RootNavigator } from './navigation/RootNavigator';

function Splash() {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, padding: 40, justifyContent: 'center', gap: 16 }}>
      <Skeleton h={28} w="50%" />
      <Skeleton h={14} w="80%" />
    </View>
  );
}

function Shell() {
  const ready = useBootstrap();
  useNativeSync(ready);
  return (
    <ThemeProvider>
      {ready ? (
        <>
          <RootNavigator />
          <ToastHost />
        </>
      ) : (
        <Splash />
      )}
    </ThemeProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}
