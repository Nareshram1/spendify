import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import { StyleSheet, Text, View, Alert, TextInput, TouchableOpacity, ScrollView, Pressable, AppState } from 'react-native';
import { refreshExpenseWidgets } from '@/utils/expenseWidgets';
import { Picker } from '@react-native-picker/picker';
import React, { useEffect, useState, useRef } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import PagerView from 'react-native-pager-view';
import LendingsAndBorrowingsPage from './lent';
import { getValueFor } from '@/utils/secureStore';
import { router } from 'expo-router';
import AnalyticsPage from './analyticsPage';
import { Audio } from 'expo-av';
import User from './home';
import RemoteAnnouncementModal from '../components/RemoteAnnouncementModal';
import { FlatList, GestureHandlerRootView } from 'react-native-gesture-handler';

import {
  addExpense,
  fetchAndSaveCategories,
  getOfflineExpenseQueue,
  loadStoredCategories,
  syncLocalExpenses,
} from '@/utils/database';
import { processRecurringExpenses } from '@/utils/recurringExpenseProcessor';
import { isSoundEnabled } from '@/utils/soundPreference';
import { useAppTheme } from '@/hooks/useAppTheme';

const MainPage = () => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const { palette } = useAppTheme();
  const pagerRef = useRef<PagerView>(null);
  const [sound, setSound] = useState<Audio.Sound | undefined>();
  const [userID, setUserID] = useState('');
  const [scroll, setScroll] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [analyticsRefreshTrigger, setAnalyticsRefreshTrigger] = useState(false);
  const hasSyncedOnceRef = useRef(false);

  useEffect(() => {
    if (!userID) return;
    refreshExpenseWidgets(userID);
    let lastActiveDay = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const currentDay = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
        if (currentDay !== lastActiveDay) {
          lastActiveDay = currentDay;
          processRecurringExpenses(userID).catch((err) =>
            console.error('Error processing recurring expenses on resume:', err)
          );
        }
        refreshExpenseWidgets(userID);
      }
    });
    return () => listener.remove();
  }, [userID]);

  async function BootPlaySound() {
    try {
      const enabled = await isSoundEnabled();
      if (!enabled) return;
      const { sound } = await Audio.Sound.createAsync(
        require('../../assets/audio/booting.mp3'),
        { shouldPlay: true }
      );
      setSound(sound);
      sound.setOnPlaybackStatusUpdate((status) => {
        //@ts-ignore
        if (status.didJustFinish) {
          sound.unloadAsync();
        }
      });
    } catch (error) {
      console.log('Error playing boot sound:', error);
    }
  }

  useEffect(() => {
    return sound ? () => { sound.unloadAsync(); } : undefined;
  }, [sound]);

  const toggleScroll = (value: boolean) => setScroll(value);

  useEffect(() => {
    const checkLoggedIn = async () => {
      const storedEmail = await getValueFor('user_email');
      const storedUserId = await getValueFor('user_id');
      if (!storedEmail && !storedUserId) {
        router.replace('/');
        return;
      }
      if (storedUserId) setUserID(storedUserId);
    };

    checkLoggedIn();
    BootPlaySound();

    const syncCategory = async () => {
      const data = await fetchAndSaveCategories();
      if (data) setCategories(data);
    };

    const loadCategories = async () => {
      const storedCategories = await loadStoredCategories();
      if (storedCategories) setCategories(storedCategories);
    };

    const syncData = async () => {
      await syncLocalExpenses();
      const storedUserId = await getValueFor('user_id');
      if (storedUserId) {
        try {
          await processRecurringExpenses(storedUserId);
        } catch (error) {
          console.error('Error processing recurring expenses:', error);
        }
      }
    };

    const unsubscribe = NetInfo.addEventListener((state) => {
      if (state.isConnected) {
        setIsOffline(false);
        if (!hasSyncedOnceRef.current) {
          hasSyncedOnceRef.current = true;
          syncCategory();
          syncData();
        }
      } else {
        setIsOffline(true);
        loadCategories();
      }
    });

    return () => unsubscribe();
  }, []);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.bg }]} edges={['left', 'right', 'bottom']}>
      <PagerView
        ref={pagerRef}
        style={styles.container}
        initialPage={1}
        scrollEnabled={scroll}
        offscreenPageLimit={2}
        onPageSelected={(e: { nativeEvent: { position: number } }) => {
          const position = e.nativeEvent.position;
          setCurrentPage(position);
          if (position === 2) {
            setAnalyticsRefreshTrigger((prev) => !prev);
          }
        }}
      >
        <View key="0" style={styles.page}>
          <LendingsAndBorrowingsPage userID={userID} />
        </View>
        <View key="1" style={styles.page}>
          <User userID={userID} toggleScroll={toggleScroll} />
        </View>
        <View key="2" style={styles.page}>
          <AnalyticsPage userID={userID} refreshTrigger={analyticsRefreshTrigger} />
        </View>
      </PagerView>

      <RemoteAnnouncementModal />
    </SafeAreaView>
  );
};

export default MainPage;

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg },
  page: { flex: 1 },
}));
