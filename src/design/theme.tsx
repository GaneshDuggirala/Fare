import React, { createContext, useContext, useMemo } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { useSettings } from '../state/settingsStore';
import { dark, light, Palette } from './tokens';

interface Theme {
  c: Palette;
  reduceMotion: boolean;
  haptics: boolean;
}

const ThemeContext = createContext<Theme>({ c: dark, reduceMotion: false, haptics: true });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pref = useSettings(s => s.prefs.theme);
  const reduceMotion = useSettings(s => s.prefs.reduceMotion);
  const haptics = useSettings(s => s.prefs.haptics);
  const system = useColorScheme();
  const mode = pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;
  const value = useMemo<Theme>(() => ({ c: mode === 'light' ? light : dark, reduceMotion, haptics }), [mode, reduceMotion, haptics]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

/** Memoised themed StyleSheet. `const s = useStyles(c => ({ box: { backgroundColor: c.surface } }))` */
export function useStyles<T extends Record<string, object>>(factory: (c: Palette) => T): T {
  const { c } = useTheme();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => StyleSheet.create(factory(c)), [c]);
}
