import React from 'react';
import { Slot } from 'expo-router';
import { AppThemeProvider } from '@/hooks/useAppTheme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

function AppLayout() {
  const { palette } = useAppTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }} edges={['top']}>
      <StatusBar style={palette.statusBarStyle} backgroundColor={palette.bg} />
      <Slot />
    </SafeAreaView>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AppLayout />
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}
