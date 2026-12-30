import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppPalette {
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceElevated: string;
  surfaceOverlay: string;
  separator: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  positive: string;
  positiveSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  statusBarStyle: 'light' | 'dark';
}

// Palettes are stable objects, so each stylesheet only needs to be created once per mode.
export function cachePaletteStyles<T>(create: (palette: AppPalette) => T) {
  const cache = new WeakMap<AppPalette, T>();
  return (palette: AppPalette): T => {
    if (!cache.has(palette)) cache.set(palette, create(palette));
    return cache.get(palette)!;
  };
}

export const LIGHT_PALETTE: AppPalette = {
  isDark: false,
  bg: '#F4F5F7',
  surface: '#FFFFFF',
  surfaceElevated: '#ECEEF2',
  surfaceOverlay: 'rgba(17, 24, 39, 0.42)',
  separator: 'rgba(17, 24, 39, 0.10)',
  textPrimary: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  primary: '#111827',
  onPrimary: '#FFFFFF',
  accent: '#0F766E',
  accentSoft: 'rgba(15, 118, 110, 0.10)',
  onAccent: '#FFFFFF',
  positive: '#15803D',
  positiveSoft: 'rgba(21, 128, 61, 0.12)',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.10)',
  warning: '#B45309',
  warningSoft: 'rgba(217, 119, 6, 0.12)',
  statusBarStyle: 'dark',
};

export const DARK_PALETTE: AppPalette = {
  isDark: true,
  bg: '#09090B',
  surface: '#141418',
  surfaceElevated: '#1F1F26',
  surfaceOverlay: 'rgba(0, 0, 0, 0.74)',
  separator: 'rgba(255, 255, 255, 0.09)',
  textPrimary: '#F9FAFB',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  primary: '#FFFFFF',
  onPrimary: '#09090B',
  accent: '#2DD4BF',
  accentSoft: 'rgba(45, 212, 191, 0.15)',
  onAccent: '#09090B',
  positive: '#30D158',
  positiveSoft: 'rgba(48, 209, 88, 0.16)',
  danger: '#FF453A',
  dangerSoft: 'rgba(255, 69, 58, 0.16)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.16)',
  statusBarStyle: 'light',
};

const STORAGE_KEY = 'spendify_theme_mode_v1';

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  palette: AppPalette;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  setMode: () => {},
  toggleTheme: () => {},
  palette: DARK_PALETTE,
  isDark: true,
});

export const AppThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('dark');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setModeState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  const isDark = mode === 'system' ? systemScheme !== 'light' : mode === 'dark';

  const toggleTheme = useCallback(() => {
    setMode(isDark ? 'light' : 'dark');
  }, [isDark, setMode]);

  const palette = useMemo(() => (isDark ? DARK_PALETTE : LIGHT_PALETTE), [isDark]);

  const value = useMemo(
    () => ({ mode, setMode, toggleTheme, palette, isDark }),
    [mode, setMode, toggleTheme, palette, isDark]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export default useAppTheme;
