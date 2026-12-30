import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect, useCallback } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, Pressable, Modal, BackHandler, Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform, DeviceEventEmitter, Switch } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import DraggableFlatList, { ScaleDecorator } from 'react-native-draggable-flatlist';
import {
  getCategoriesForUser,
  addCategory,
  addExpense,
  deleteExpensesByCategory,
  deleteCategory,
  renameCategory,
  fetchAndSaveCategories,
  syncLocalExpenses,
  getPendingOfflineExpenseCount,
} from '../../utils/database';
import NetInfo from '@react-native-community/netinfo';
import { deleteValueFor, getValueFor, save } from '../../utils/secureStore';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons, Feather, MaterialIcons } from '@expo/vector-icons';
import DatePicker from 'react-native-modern-datepicker';
import { Audio } from 'expo-av';
import Analytics from './analyticsHome';
import AppBar from './appBar';
import AppTutorialModal from '../components/AppTutorialModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { clearExpenseWidgets, refreshExpenseWidgets } from '@/utils/expenseWidgets';
import { useActiveDate } from '@/hooks/useActiveDate';
import { useAppTheme, ThemeMode } from '@/hooks/useAppTheme';
import ExpenseSearchModal from '../components/ExpenseSearchModal';
import { AnimatedPressable } from '../components/AnimatedPrimitives';
import { isSoundEnabled, setSoundEnabled, subscribeSoundEnabled } from '@/utils/soundPreference';
type Category = {
  id: number;
  name: string;
  user_id: string;
};
interface UserPageProp {
  userID: string,
  toggleScroll: (value: boolean) => void;
}
const User: React.FC<UserPageProp> = ({ userID, toggleScroll }) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const { palette, mode: themeMode, setMode: setThemeMode } = useAppTheme();
  const [searchVisible, setSearchVisible] = useState(false);
  const [sound, setSound] = useState();
  const [isBottomSheetOpen, setIsBottomSheetOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCategory, setNewCategory] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [selectedCategoryName, setSelectedCategoryName] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [profileModalVisible, setProfileModalVisible] = useState<boolean | any>(false);
  const [tutorialVisible, setTutorialVisible] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [refreshAnalytics, setRefreshAnalytics] = useState<boolean>(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [renameCategoryName, setRenameCategoryName] = useState('');
  const [isRenamingCategory, setIsRenamingCategory] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [lastTap, setLastTap] = useState<{ [key: number]: number; }>({});
  const [categoryInfoModalVisible, setCategoryInfoModalVisible] = useState(false);
  const [expenseDescription, setExpenseDescription] = useState('');
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [isAddingDescription, setIsAddingDescription] = useState(false);
  // Validation states
  const [amountError, setAmountError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const { selectedDate: date, setSelectedDate: setDate } = useActiveDate({
    format: 'dash',
    onDayChange: () => {
      setRefreshAnalytics((prev) => !prev);
    },
  });
  const [openModal, setOpenModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [soundEnabled, setSoundEnabledState] = useState(true);

  useEffect(() => {
    isSoundEnabled().then(setSoundEnabledState);
    return subscribeSoundEnabled(setSoundEnabledState);
  }, []);
  useEffect(() => {
    const listener = DeviceEventEmitter.addListener('SpendifyWidgetExpensesImported', () => {
      setRefreshAnalytics((previous) => !previous);
      if (userID) getPendingOfflineExpenseCount(userID).then(setPendingSyncCount);
    });
    return () => listener.remove();
  }, [userID]);
  useEffect(() => {
    if (!userID) return;
    const timer = setTimeout(() => { refreshExpenseWidgets(userID); }, 600);
    return () => clearTimeout(timer);
  }, [userID, categories, refreshAnalytics]);
  useEffect(() => {
    const backAction = () => {
      if (isBottomSheetOpen) {
        setIsBottomSheetOpen(false);
        return true;
      }
      if (openModal) {
        setOpenModal(false);
        return true;
      }
      if (isModalVisible) {
        setIsModalVisible(false);
        return true;
      }
      if (profileModalVisible) {
        setProfileModalVisible(false);
        return true;
      }
      if (categoryInfoModalVisible) {
        setCategoryInfoModalVisible(false);
        return true;
      }
      return false;
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [isBottomSheetOpen, openModal, isModalVisible, profileModalVisible, categoryInfoModalVisible]);

  useEffect(() => {
    const checkFirstTimeTutorial = async () => {
      try {
        const seen = await AsyncStorage.getItem('spendify_tutorial_seen_v1');
        if (seen !== 'true') {
          setTutorialVisible(true);
        }
      } catch (err) {
        console.log('Error checking tutorial status:', err);
      }
    };
    checkFirstTimeTutorial();
  }, []);

  const handleManualSync = useCallback(async () => {
    if (!userID || isSyncing) return;
    setIsSyncing(true);
    try {
      const res = await syncLocalExpenses();
      const remaining = await getPendingOfflineExpenseCount(userID);
      setPendingSyncCount(remaining);
      if (res.synced > 0) {
        setRefreshAnalytics((prev) => !prev);
      }
    } catch (err) {
      console.log('Sync error:', err);
    } finally {
      setIsSyncing(false);
    }
  }, [userID, isSyncing]);

  useEffect(() => {
    if (!userID) return;

    const refreshPending = async () => {
      const count = await getPendingOfflineExpenseCount(userID);
      setPendingSyncCount(count);
    };
    refreshPending();

    const unsubscribe = NetInfo.addEventListener(async (state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOffline(!online);
      if (online) {
        const res = await syncLocalExpenses();
        const remaining = await getPendingOfflineExpenseCount(userID);
        setPendingSyncCount(remaining);
        if (res.synced > 0) {
          setRefreshAnalytics((prev) => !prev);
        }
      } else {
        await refreshPending();
      }
    });

    return () => unsubscribe();
  }, [userID]);

  const handleCloseTutorial = async () => {
    setTutorialVisible(false);
    try {
      await AsyncStorage.setItem('spendify_tutorial_seen_v1', 'true');
    } catch (err) {
      console.log('Error saving tutorial status:', err);
    }
  };
  async function SuccessPlaySound() {
    try {
      const enabled = await isSoundEnabled();
      if (!enabled) return;
      // Same pattern: create + auto‐play
      const { sound } = await Audio.Sound.createAsync(
        require('../../assets/audio/success.mp3'),
        { shouldPlay: true }
      );
      //@ts-ignore
      setSound(sound);
      sound.setOnPlaybackStatusUpdate((status) => {
        //@ts-ignore
        if (status.didJustFinish) {
          sound.unloadAsync();
        }
      });
    } catch (error) {
      console.log('Error playing success sound:', error);
    }
  }
  async function ErrorPlaySound() {
    try {
      const enabled = await isSoundEnabled();
      if (!enabled) return;
      // 1) Create the Sound and start playing immediately
      const { sound } = await Audio.Sound.createAsync(
        require('../../assets/audio/error.mp3'),
        { shouldPlay: true }
      );
      //@ts-ignore
      setSound(sound);
      // 2) Unload as soon as playback finishes
      sound.setOnPlaybackStatusUpdate((status) => {
        //@ts-ignore
        if (status.didJustFinish) {
          sound.unloadAsync();
        }
      });
    } catch (error) {
      console.log('Error playing error sound:', error);
    }
  }
  useEffect(() => {
    return sound
      ? () => {
        //@ts-ignore
        sound.unloadAsync();
      }
      : undefined;
  }, [sound]);
  useEffect(() => {
    const getCategories = async () => {
      if (!userID) return;
      setIsLoading(true);
      try {
        const data = await getCategoriesForUser(userID);
        let storedOrder = await AsyncStorage.getItem(`categoryOrder_${userID}`);
        if (!storedOrder) {
          const legacyOrder = await getValueFor(`categoryOrder_${userID}`);
          if (legacyOrder) {
            storedOrder = legacyOrder;
            await AsyncStorage.setItem(`categoryOrder_${userID}`, legacyOrder);
            await deleteValueFor(`categoryOrder_${userID}`).catch(() => {});
          }
        }
        if (storedOrder) {
          const orderedIds = JSON.parse(storedOrder);
          const orderedCategories = orderedIds.map((id: number) => data.find(cat => cat.id === id)).filter(Boolean);
          const newCategories = data.filter(cat => !orderedIds.includes(cat.id));
          setCategories([...orderedCategories, ...newCategories]);
        } else {
          setCategories(data);
        }
      } catch (error: any) {
        Alert.alert('Error', error.message);
      } finally {
        setIsLoading(false);
      }
    };
    if (userID) {
      getCategories();
    }
  }, [userID]);
  useFocusEffect(
    useCallback(() => {
      if (!userID) return;
      let active = true;
      const syncOnFocus = async () => {
        try {
          const data = await getCategoriesForUser(userID);
          if (!active) return;
          const storedOrder = await AsyncStorage.getItem(`categoryOrder_${userID}`);
          if (storedOrder) {
            const orderedIds = JSON.parse(storedOrder);
            const orderedCategories = orderedIds.map((id: number) => data.find(cat => cat.id === id)).filter(Boolean);
            const newCategories = data.filter(cat => !orderedIds.includes(cat.id));
            setCategories([...orderedCategories, ...newCategories]);
          } else {
            setCategories(data);
          }
          const reopen = await AsyncStorage.getItem('spendify_reopen_tutorial_v1');
          if (reopen === 'true' && active) {
            await AsyncStorage.removeItem('spendify_reopen_tutorial_v1');
            setTutorialVisible(true);
          }
        } catch (err) {
          console.log('Error refreshing categories on focus:', err);
        }
      };
      syncOnFocus();
      return () => {
        active = false;
      };
    }, [userID])
  );
  useEffect(() => {
    toggleScroll(!isBottomSheetOpen);
  }, [isBottomSheetOpen]);
  // Validation functions
  const validateAmount = (value: string): { isValid: boolean, value: number; } => {
    console.log('Validating amount:', value);
    let numValue = 0;
    value.split('+').forEach((item) => !isNaN(numValue += parseFloat(item)));
    console.log('Parsed amount:', numValue);
    if (!value.trim()) {
      setAmountError('Amount is required');
      return { isValid: false, value: numValue };
    }
    if (isNaN(numValue) || numValue <= 0) {
      setAmountError('Please enter a valid amount greater than 0');
      return { isValid: false, value: numValue };
    }
    if (numValue > 1000000) {
      setAmountError('Amount seems too large. Please verify.');
      return { isValid: false, value: numValue };
    }
    setAmountError('');
    return { isValid: true, value: numValue };
  };
  const validateCategory = () => {
    if (!selectedCategory) {
      setCategoryError('Please select a category');
      return { isValid: false, value: selectedCategory };
    }
    setCategoryError('');
    return { isValid: true, value: selectedCategory };
  };
  const handleAddCategory = async () => {
    if (!newCategory.trim()) {
      Alert.alert('Validation Error', 'Category name cannot be empty');
      return;
    }
    if (newCategory.length > 20) {
      Alert.alert('Validation Error', 'Category name should be less than 20 characters');
      return;
    }
    const existingCategory = categories.find(category =>
      category.name.toLowerCase() === newCategory.toLowerCase()
    );
    if (existingCategory) {
      Alert.alert('Category Exists', 'This category already exists');
      return;
    }
    setIsAddingCategory(true);
    try {
      const data = await addCategory(newCategory.trim(), userID);
      const updatedCategories = [...categories, ...data];
      setCategories(updatedCategories);
      const ids = updatedCategories.map(cat => cat.id);
      await AsyncStorage.setItem(`categoryOrder_${userID}`, JSON.stringify(ids));
      setNewCategory('');
      setIsCreatingCategory(false);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setIsAddingCategory(false);
    }
  };
  const handleAddExpense = async () => {
    const { isValid, value } = validateAmount(amount);
    const isCategoryValid = validateCategory();
    if (!isValid || !isCategoryValid) {
      await ErrorPlaySound();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setIsAddingExpense(true);
    try {
      const istOffset = 5.5 * 60 * 60000;
      const currentDate = new Date(new Date().getTime() + istOffset).toISOString().split('T')[0];
      const isCustomDate = date !== currentDate;
      const sendData = {
        amount: value,
        category_id: selectedCategory,
        user_id: userID,
        expense_method: paymentMethod,
        created_at: isCustomDate ? `${date}T10:00:00.000Z` : date,
        expense_date: isCustomDate ? `${date}T10:00:00.000Z` : date,
        description: expenseDescription.trim() ? expenseDescription.trim() : null,
      };
      const result = await addExpense(sendData);
      if (result?.offline) {
        const count = await getPendingOfflineExpenseCount(userID);
        setPendingSyncCount(count);
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      await SuccessPlaySound();
      setAmount('');
      setExpenseDescription('');
      setIsAddingDescription(false);
      setSelectedCategory(null);
      setSelectedCategoryName('');
      setAmountError('');
      setCategoryError('');
      setRefreshAnalytics(!refreshAnalytics);
    } catch (error: any) {
      Alert.alert('Error', error.message);
      await ErrorPlaySound();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsAddingExpense(false);
    }
  };
  const handleOpen = () => {
    setIsBottomSheetOpen(true);
  };
  const handleClose = () => {
    setIsBottomSheetOpen(false);
  };
  const handleRenameCategory = async () => {
    if (!categoryToDelete) return;
    const trimmedName = renameCategoryName.trim();
    if (!trimmedName) {
      Alert.alert('Validation Error', 'Category name cannot be empty');
      return;
    }
    if (trimmedName.length > 20) {
      Alert.alert('Validation Error', 'Category name should be less than 20 characters');
      return;
    }
    if (trimmedName === categoryToDelete.name) {
      setIsModalVisible(false);
      return;
    }
    const existingCategory = categories.find(
      (category) =>
        category.id !== categoryToDelete.id &&
        category.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (existingCategory) {
      Alert.alert('Category Exists', 'A category with this name already exists');
      return;
    }
    setIsRenamingCategory(true);
    try {
      await renameCategory(categoryToDelete.id, trimmedName);
      setCategories((prev) =>
        prev.map((cat) =>
          cat.id === categoryToDelete.id ? { ...cat, name: trimmedName } : cat
        )
      );
      if (selectedCategory === categoryToDelete.id) {
        setSelectedCategoryName(trimmedName);
      }
      await fetchAndSaveCategories();
      setRefreshAnalytics((prev) => !prev);
      setCategoryToDelete(null);
      setRenameCategoryName('');
      setIsModalVisible(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setIsRenamingCategory(false);
    }
  };

  const handleDeleteCategory = async () => {
    if (categoryToDelete) {
      Alert.alert(
        'Delete Category',
        `Are you sure you want to delete "${categoryToDelete.name}"? This will also delete all expenses in this category.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              try {
                await deleteExpensesByCategory(categoryToDelete.id);
                await deleteCategory(categoryToDelete.id);
                const updatedCategories = categories.filter(category => category.id !== categoryToDelete.id);
                setCategories(updatedCategories);
                const updatedIds = updatedCategories.map(cat => cat.id);
                await AsyncStorage.setItem(`categoryOrder_${userID}`, JSON.stringify(updatedIds));
                setCategoryToDelete(null);
                setIsModalVisible(false);
                Alert.alert('Success', 'Category deleted successfully');
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              } catch (error: any) {
                Alert.alert('Error', error.message);
              }
            },
          },
        ]
      );
    }
  };
  const handleDragEnd = useCallback(async ({ data }: { data: Category[]; }) => {
    setCategories(data);
    const ids = data.map(cat => cat.id);
    await AsyncStorage.setItem(`categoryOrder_${userID}`, JSON.stringify(ids));
  }, [userID]);
  const renderCategoryItem = useCallback(({ item, drag, isActive }: { item: Category, drag: () => void, isActive: boolean; }) => {
    const handleCategoryPress = () => {
      const now = Date.now();
      const DOUBLE_PRESS_DELAY = 300;
      const itemLastTap = lastTap[item.id] || 0;
      if (itemLastTap && (now - itemLastTap) < DOUBLE_PRESS_DELAY) {
        // Double tap detected - show category options (rename / delete)
        setCategoryToDelete(item);
        setRenameCategoryName(item.name);
        setIsModalVisible(true);
        // Reset the tap timing
        setLastTap(prev => ({ ...prev, [item.id]: 0 }));
      } else {
        // Single tap - select category
        setSelectedCategory(item.id);
        setSelectedCategoryName(item.name);
        setCategoryError('');
        Haptics.selectionAsync();
        // Record this tap time
        setLastTap(prev => ({ ...prev, [item.id]: now }));
      }
    };
    return (
      <ScaleDecorator>
        <TouchableOpacity
          style={[
            styles.categoryPill,
            selectedCategory === item.id && styles.selectedCategoryPill,
            isActive && { transform: [{ scale: 1.1 }], opacity: 0.8 },
          ]}
          onPress={handleCategoryPress}
          onLongPress={drag}
          disabled={isActive}
          activeOpacity={0.7}
        >
          <Text style={[styles.categoryText, selectedCategory === item.id && { color: palette.accent }]}>{item.name}</Text>
        </TouchableOpacity>
      </ScaleDecorator>
    );
  }, [selectedCategory, lastTap, styles, palette]);
  const renderPaymentMethod = (method: string, icon: any) => (
    <TouchableOpacity
      style={[
        styles.paymentMethodButton,
        paymentMethod === method && styles.selectedPaymentMethod
      ]}
      onPress={() => {
        setPaymentMethod(method);
        Haptics.selectionAsync();
      }}
      activeOpacity={0.7}
    >
      <Ionicons
        name={icon}
        size={19}
        color={paymentMethod === method ? palette.onAccent : palette.textSecondary}
      />
      <Text style={[
        styles.paymentMethodText,
        paymentMethod === method && styles.selectedPaymentMethodText
      ]}>
        {method.toUpperCase()}
      </Text>
    </TouchableOpacity>
  );
  const handleLogOut = async () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await deleteValueFor('user_id');
            await deleteValueFor('user_email');
            await clearExpenseWidgets();
            router.replace('/');
          }
        }
      ]
    );
  };
  const handleDateChange = (selectedDate: string) => {
    // Normalize date picker output (YYYY/MM/DD) to YYYY-MM-DD
    setDate(selectedDate.replace(/\//g, '-'));
  };
  const expressionTotal = React.useMemo(() => {
    if (!amount.includes('+')) return null;
    const parts = amount.split('+').map((p) => p.trim()).filter(Boolean);
    if (parts.length < 2) return null;
    let sum = 0;
    for (const p of parts) {
      const n = parseFloat(p);
      if (isNaN(n) || n < 0) return null;
      sum += n;
    }
    return sum > 0 ? sum : null;
  }, [amount]);
  const isFormValid = amount && selectedCategory && !amountError && !categoryError;
  return (
    <GestureHandlerRootView style={[styles.container, { backgroundColor: palette.bg }]}>
      <AppBar
        setProfileModalVisible={setProfileModalVisible}
        onOpenSearch={() => setSearchVisible(true)}
      />
      <ExpenseSearchModal
        visible={searchVisible}
        userID={userID}
        onClose={() => setSearchVisible(false)}
        onChanged={() => setRefreshAnalytics((prev) => !prev)}
      />
      {(isOffline || pendingSyncCount > 0) && (
        <View style={[styles.syncBanner, isOffline ? styles.syncBannerOffline : styles.syncBannerOnline]}>
          <View style={styles.syncBannerLeft}>
            <Ionicons
              name={isOffline ? 'cloud-offline-outline' : 'cloud-upload-outline'}
              size={16}
              color={isOffline ? palette.warning : palette.textPrimary}
            />
            <Text style={styles.syncBannerText}>
              {isOffline
                ? `Offline mode${pendingSyncCount > 0 ? ` · ${pendingSyncCount} pending sync` : ' · Changes saved locally'}`
                : `${pendingSyncCount} offline ${pendingSyncCount === 1 ? 'expense' : 'expenses'} ready to sync`}
            </Text>
          </View>
          {!isOffline && pendingSyncCount > 0 && (
            <TouchableOpacity
              onPress={handleManualSync}
              disabled={isSyncing}
              style={styles.syncNowBtn}
            >
              <Text style={styles.syncNowText}>{isSyncing ? 'Syncing...' : 'Sync Now'}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      <Analytics refresh={refreshAnalytics} userID={userID} />
      <Modal
        visible={isBottomSheetOpen}
        transparent={true}
        animationType="slide"
        onRequestClose={handleClose}
      >
        <GestureHandlerRootView style={styles.sheetModalOverlay}>
          <Pressable style={styles.sheetBackdrop} onPress={handleClose} />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.sheetKeyboardAvoid}
          >
            <View style={styles.sheetContainer}>
              <View style={styles.sheetHandle} />
              <ScrollView
                contentContainerStyle={styles.bottomSheetContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
            <View style={styles.bottomSheetHeader}>
              <Text style={styles.mainTextBS}>Add Expense</Text>
              <View style={styles.sheetHeaderRight}>
                <Pressable
                  style={styles.dateButton}
                  onPress={() => setOpenModal(true)}
                >
                  <Feather name="calendar" size={18} color={stylePalette.textPrimary} />
                  <Text style={styles.dateButtonText}>{date.replace(/\//g, '-')}</Text>
                </Pressable>
                <Pressable onPress={handleClose} style={styles.sheetCloseBtn} hitSlop={8}>
                  <Ionicons name="close" size={22} color={palette.textSecondary} />
                </Pressable>
              </View>
            </View>
            {/* Amount Input + Minimal Add Description Toggle */}
            <View style={styles.inputSection}>
              <View style={styles.categoryHeaderWithInfo}>
                <Text style={[styles.inputLabel, { marginBottom: 0 }]}>Amount</Text>
                <TouchableOpacity
                  style={styles.newCategoryToggleBtn}
                  onPress={() => {
                    if (isAddingDescription) setExpenseDescription('');
                    setIsAddingDescription(!isAddingDescription);
                  }}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name={isAddingDescription ? 'close' : 'add'} size={15} color={stylePalette.textPrimary} />
                  <Text style={styles.newCategoryToggleText}>
                    {isAddingDescription ? 'Cancel' : 'Add Description'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={[
                styles.amountInputContainer,
                amountError ? styles.inputError : null
              ]}>
                <Text style={styles.currencySymbol}>₹</Text>
                <TextInput
                  style={styles.amountInput}
                  placeholder="0.00"
                  placeholderTextColor={palette.textMuted}
                  keyboardType="phone-pad"
                  value={amount}
                  onChangeText={(text) => {
                    setAmount(text);
                    validateAmount(text);
                  }}
                  onBlur={() => validateAmount(amount)}
                />
                {expressionTotal !== null && (
                  <View style={[styles.liveTotalPill, { backgroundColor: palette.accentSoft }]}>
                    <Text style={[styles.liveTotalText, { color: palette.accent }]}>
                      = ₹{expressionTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </Text>
                  </View>
                )}
              </View>
              {amountError ? (
                <Text style={styles.errorText}>{amountError}</Text>
              ) : null}

              <View style={styles.quickAmountsRow}>
                {[50, 100, 200, 500].map((preset) => (
                  <TouchableOpacity
                    key={preset}
                    style={styles.quickAmountChip}
                    activeOpacity={0.7}
                    onPress={() => {
                      const next = amount.trim() ? `${amount}+${preset}` : `${preset}`;
                      setAmount(next);
                      validateAmount(next);
                      Haptics.selectionAsync();
                    }}
                  >
                    <Text style={styles.quickAmountText}>+₹{preset}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {isAddingDescription && (
                <>
                  <Text style={[styles.inputLabel, { marginTop: 10 }]}>Description (optional)</Text>
                  <View style={styles.descriptionInputContainer}>
                    <Ionicons name="document-text-outline" size={18} color={stylePalette.textPrimary} style={{ marginRight: 8 }} />
                    <TextInput
                      style={styles.descriptionInput}
                      placeholder="What was this for?"
                      placeholderTextColor={palette.textMuted}
                      value={expenseDescription}
                      onChangeText={setExpenseDescription}
                      maxLength={60}
                      autoFocus
                    />
                    {expenseDescription.length > 0 && (
                      <TouchableOpacity onPress={() => setExpenseDescription('')} hitSlop={8}>
                        <Ionicons name="close-circle" size={16} color="#888" />
                      </TouchableOpacity>
                    )}
                  </View>
                </>
              )}
            </View>
            {/* Payment Methods */}
            <View style={styles.inputSection}>
              <Text style={styles.inputLabel}>Payment Method</Text>
              <View style={styles.paymentMethodsContainer}>
                {renderPaymentMethod('upi', 'phone-portrait-outline')}
                {renderPaymentMethod('cash', 'wallet-outline')}
              </View>
            </View>
            {/* Categories */}
            <View style={styles.inputSection}>
              <View style={styles.categoryHeaderWithInfo}>
                <View style={styles.categoryTitleRow}>
                  <Text style={styles.inputLabel}>Category</Text>
                  <TouchableOpacity
                    style={styles.infoButton}
                    onPress={() => setCategoryInfoModalVisible(true)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="information-circle-outline" size={18} color={stylePalette.textPrimary} />
                  </TouchableOpacity>
                </View>
                {/* Minimal Add Category Toggle */}
                <TouchableOpacity
                  style={styles.newCategoryToggleBtn}
                  onPress={() => setIsCreatingCategory(!isCreatingCategory)}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name={isCreatingCategory ? 'close' : 'add'} size={15} color={stylePalette.textPrimary} />
                  <Text style={styles.newCategoryToggleText}>
                    {isCreatingCategory ? 'Cancel' : 'New Category'}
                  </Text>
                </TouchableOpacity>
              </View>
              {/* Minimal inline category creator when expanded */}
              {isCreatingCategory && (
                <View style={styles.newCategoryContainer}>
                  <TextInput
                    style={styles.newCategoryInput}
                    placeholder="New category name"
                    placeholderTextColor={palette.textMuted}
                    value={newCategory}
                    onChangeText={setNewCategory}
                    maxLength={20}
                    autoFocus
                  />
                  <TouchableOpacity
                    style={[
                      styles.addCategoryButton,
                      isAddingCategory && styles.buttonDisabled,
                    ]}
                    onPress={handleAddCategory}
                    disabled={isAddingCategory}
                    activeOpacity={0.7}
                  >
                    {isAddingCategory ? (
                      <ActivityIndicator color={stylePalette.onAccent} size="small" />
                    ) : (
                      <MaterialIcons name="check" size={20} color={stylePalette.onAccent} />
                    )}
                  </TouchableOpacity>
                </View>
              )}
              {isLoading ? (
                <ActivityIndicator color={stylePalette.textPrimary} size="small" style={styles.loadingIndicator} />
              ) : (
                <DraggableFlatList
                  data={categories}
                  extraData={`${selectedCategory}-${palette.isDark}`}
                  renderItem={renderCategoryItem}
                  keyExtractor={(item) => item.id.toString()}
                  onDragEnd={handleDragEnd}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.categoryListContent}
                />
              )}
              {categoryError ? (
                <Text style={styles.errorText}>{categoryError}</Text>
              ) : null}
            </View>
            {/* Add Expense Button */}
            <TouchableOpacity
              style={[
                styles.addExpenseButton,
                !isFormValid && styles.addExpenseButtonDisabled
              ]}
              onPress={handleAddExpense}
              disabled={!isFormValid || isAddingExpense}
              activeOpacity={0.8}
            >
              {isAddingExpense ? (
                <ActivityIndicator color={isFormValid ? palette.onAccent : palette.textMuted} size="small" />
              ) : (
                <>
                  <MaterialIcons name="add-circle-outline" size={20} color={isFormValid ? palette.onAccent : palette.textMuted} />
                  <Text style={[styles.buttonText, { color: isFormValid ? palette.onAccent : palette.textMuted }]}>Add expense</Text>
                </>
              )}
            </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </GestureHandlerRootView>
      </Modal>
      {!isBottomSheetOpen && (
        <AnimatedPressable
          style={[styles.AddExpenseButton, { backgroundColor: palette.accent, shadowColor: palette.accent }]}
          onPress={handleOpen}
          scaleTo={0.96}
        >
          <MaterialIcons name="add-circle-outline" size={21} color={palette.onAccent} />
          <Text style={[styles.buttonText, { color: palette.onAccent }]}>Add expense</Text>
        </AnimatedPressable>
      )}
      {/* Manage Category Modal (Rename / Delete) */}
      <Modal
        visible={isModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <TouchableOpacity
              style={styles.infoModalCloseButton}
              onPress={() => setIsModalVisible(false)}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={22} color={stylePalette.textSecondary} />
            </TouchableOpacity>
            <MaterialIcons name="edit" size={32} color={stylePalette.textPrimary} style={styles.warningIcon} />
            <Text style={styles.warningTitle}>Manage Category</Text>
            <Text style={styles.renameLabel}>Rename "{categoryToDelete?.name}"</Text>
            <View style={styles.renameRow}>
              <TextInput
                style={styles.renameInput}
                placeholder="Category name"
                placeholderTextColor={palette.textMuted}
                value={renameCategoryName}
                onChangeText={setRenameCategoryName}
                maxLength={20}
              />
              <TouchableOpacity
                style={[
                  styles.renameSaveButton,
                  (isRenamingCategory || !renameCategoryName.trim()) && styles.buttonDisabled,
                ]}
                onPress={handleRenameCategory}
                disabled={isRenamingCategory || !renameCategoryName.trim()}
                activeOpacity={0.8}
              >
                {isRenamingCategory ? (
                  <ActivityIndicator color={stylePalette.onPrimary} size="small" />
                ) : (
                  <Text style={styles.renameSaveButtonText}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
            <View style={styles.modalDivider} />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setIsModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.deleteButton]}
                onPress={handleDeleteCategory}
              >
                <Text style={styles.deleteButtonText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Profile Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={profileModalVisible}
        onRequestClose={() => setProfileModalVisible(false)}
      >
        <View style={styles.centeredView}>
          <View style={styles.modalView}>
            <Pressable
              onPress={() => setProfileModalVisible(false)}
              style={styles.closeModalButton}
            >
              <Ionicons name="close" size={22} color={stylePalette.textSecondary} />
            </Pressable>
            <View style={styles.profileContent}>
              <Ionicons name="person-circle" size={58} color={stylePalette.textPrimary} />
              <Text style={styles.profileTitle}>Account</Text>
            </View>
            <TouchableOpacity
              style={styles.manageAccountButton}
              onPress={() => {
                setProfileModalVisible(false);
                router.push("/account");
              }}
            >
              <MaterialIcons name="settings" size={20} color={stylePalette.textSecondary} />
              <Text style={styles.manageAccountButtonText}>Manage Account</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.manageAccountButton}
              onPress={() => {
                setProfileModalVisible(false);
                router.push("/automation");
              }}
            >
              <MaterialIcons name="refresh" size={20} color={stylePalette.textSecondary} />
              <Text style={styles.manageAccountButtonText}>Automation</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.manageAccountButton}
              onPress={() => {
                setProfileModalVisible(false);
                router.push("/tools");
              }}
              disabled={true}
            >
              <MaterialIcons name="build" size={20} color={stylePalette.textSecondary} />
              <Text style={[styles.manageAccountButtonText, { color: palette.textMuted }]}>Tools (Coming soon)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.manageAccountButton}
              onPress={() => {
                setProfileModalVisible(false);
                setTutorialVisible(true);
              }}
            >
              <MaterialIcons name="school" size={20} color={stylePalette.textSecondary} />
              <Text style={styles.manageAccountButtonText}>App Tutorial</Text>
            </TouchableOpacity>
            <View style={{ width: '100%', marginTop: 14 }}>
              <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: 'InterSemiBold', marginBottom: 8 }}>
                Appearance
              </Text>
              <View style={{ flexDirection: 'row', backgroundColor: palette.surface, borderRadius: 10, padding: 3, gap: 2 }}>
                {(['light', 'dark', 'system'] as ThemeMode[]).map((opt) => {
                  const active = themeMode === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      onPress={() => setThemeMode(opt)}
                      style={{
                        flex: 1,
                        paddingVertical: 7,
                        borderRadius: 8,
                        alignItems: 'center',
                        backgroundColor: active ? palette.primary : 'transparent',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontFamily: 'InterSemiBold',
                          color: active ? palette.onPrimary : palette.textSecondary,
                          textTransform: 'capitalize',
                        }}
                      >
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
            <View style={[styles.soundSettingRow, { backgroundColor: palette.surfaceElevated, borderColor: palette.separator }]}>
              <View style={styles.soundSettingLeft}>
                <Ionicons
                  name={soundEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
                  size={20}
                  color={soundEnabled ? palette.accent : palette.textMuted}
                />
                <Text style={styles.soundSettingLabel}>Sound Effects</Text>
              </View>
              <Switch
                value={soundEnabled}
                onValueChange={(val) => {
                  setSoundEnabledState(val);
                  setSoundEnabled(val);
                }}
                trackColor={{ false: palette.separator, true: palette.accent }}
                thumbColor="#FFFFFF"
              />
            </View>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={handleLogOut}
            >
              <MaterialIcons name="logout" size={20} color="#FF453A" />
              <Text style={styles.logoutButtonText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <AppTutorialModal
        visible={tutorialVisible}
        onClose={handleCloseTutorial}
      />
      {/* Date Picker Modal */}
      <Modal visible={openModal} transparent={true} animationType="slide">
        <View style={styles.modalContainer1}>
          <View style={styles.datePickerContent1}>
            <DatePicker
              mode="calendar"
              onSelectedChange={handleDateChange}
              selected={date.replace(/-/g, '/')}
              current={date.replace(/-/g, '/')}
              options={{
                backgroundColor: palette.surface,
                textHeaderColor: palette.textPrimary,
                textDefaultColor: palette.textPrimary,
                textSecondaryColor: palette.textSecondary,
                selectedTextColor: palette.onPrimary,
                mainColor: palette.primary,
                borderColor: palette.separator,
              }}
            />
            <Pressable onPress={() => setOpenModal(false)} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      {/* Category Info modal */}
      <Modal
        visible={categoryInfoModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setCategoryInfoModalVisible(false)}
      >
        <View style={styles.infoModalContainer}>
          <View style={styles.infoModalContent}>
            <TouchableOpacity
              style={styles.infoModalCloseButton}
              onPress={() => setCategoryInfoModalVisible(false)}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={22} color={stylePalette.textSecondary} />
            </TouchableOpacity>
            <View style={styles.infoModalHeader}>
              <Ionicons name="information-circle" size={32} color={stylePalette.textPrimary} />
              <Text style={styles.infoModalTitle}>Category Instructions</Text>
            </View>
            <View style={styles.instructionsList}>
              <View style={styles.instructionItem}>
                <Ionicons name="finger-print" size={20} color="#4CAF50" />
                <Text style={styles.instructionText}>
                  <Text style={styles.instructionBold}>Single Tap:</Text> Select category
                </Text>
              </View>
              <View style={styles.instructionItem}>
                <Ionicons name="finger-print" size={20} color="#FF9800" />
                <Text style={styles.instructionText}>
                  <Text style={styles.instructionBold}>Double Tap:</Text> Rename or delete category
                </Text>
              </View>
              <View style={styles.instructionItem}>
                <Ionicons name="move" size={20} color="#2196F3" />
                <Text style={styles.instructionText}>
                  <Text style={styles.instructionBold}>Long Press:</Text> Drag to reorder
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.infoModalGotItButton}
              onPress={() => setCategoryInfoModalVisible(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.infoModalGotItText}>Got It!</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </GestureHandlerRootView>
  );
};
export default User;
const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  icon: {
    marginHorizontal: 10,
    color: palette.textPrimary,
    alignSelf: 'flex-end'
  },
  AppNameText: {
    color: palette.textPrimary,
    fontSize: 22,
    fontFamily: 'InterBold',
    letterSpacing: -0.4,
  },
  AppBar: {
    flex: 1,
    flexDirection: 'row',
    maxHeight: '8%',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 8
  },
  AddExpenseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accent,
    borderRadius: 999,
    height: 54,
    marginTop: 6,
    marginBottom: 10,
    marginHorizontal: 20,
    gap: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  quickAmountsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  quickAmountChip: {
    flex: 1,
    backgroundColor: palette.surfaceElevated,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  quickAmountText: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    fontVariant: ['tabular-nums'],
  },
  buttonText: {
    color: palette.onPrimary,
    fontFamily: 'InterBold',
    fontSize: 15,
  },
  sheetModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: palette.surfaceOverlay,
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheetKeyboardAvoid: {
    width: '100%',
    maxHeight: '90%',
  },
  sheetContainer: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: palette.separator,
    paddingTop: 10,
    maxHeight: '100%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.textMuted,
    opacity: 0.35,
    marginBottom: 10,
  },
  sheetHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sheetCloseBtn: {
    padding: 4,
  },
  mainTextBS: {
    color: palette.textPrimary,
    fontSize: 20,
    fontFamily: 'InterBold',
    letterSpacing: -0.3,
  },
  bottomSheetContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 24,
  },
  bottomSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.separator,
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.separator,
    gap: 6,
  },
  dateButtonText: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  inputSection: {
    marginBottom: 16,
  },
  inputLabel: {
    color: palette.textSecondary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    marginBottom: 8,
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceElevated,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  inputError: {
    borderColor: '#FF453A',
  },
  currencySymbol: {
    color: palette.textPrimary,
    fontSize: 26,
    fontFamily: 'InterBold',
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    color: palette.textPrimary,
    fontSize: 26,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
    padding: 0,
  },
  errorText: {
    color: '#FF453A',
    fontSize: 12,
    fontFamily: 'InterRegular',
    marginTop: 5,
    marginLeft: 2,
  },
  paymentMethodsContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  paymentMethodButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceElevated,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
    flex: 1,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: palette.separator,
  },
  selectedPaymentMethod: {
    backgroundColor: palette.accent,
    borderColor: palette.accent,
  },
  paymentMethodText: {
    color: palette.textSecondary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  selectedPaymentMethodText: {
    color: palette.onAccent,
  },
  categoryScrollView: {
    maxHeight: 120,
  },
  categoryListContent: {
    gap: 8,
    paddingHorizontal: 2,
  },
  categoryPill: {
    borderRadius: 12,
    backgroundColor: palette.surfaceElevated,
    paddingVertical: 11,
    paddingHorizontal: 15,
    marginRight: 8,
    minWidth: 74,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: palette.separator,
  },
  selectedCategoryPill: {
    backgroundColor: palette.accentSoft,
    borderColor: palette.accent,
  },
  categoryText: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    textAlign: 'center',
  },
  categoryCheckmark: {
    marginTop: 2,
  },
  loadingIndicator: {
    padding: 20,
  },
  descriptionInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  descriptionInput: {
    flex: 1,
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterRegular',
    padding: 0,
  },
  categoryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  newCategoryToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  newCategoryToggleText: {
    color: palette.textPrimary,
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  newCategoryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    marginTop: 4,
  },
  newCategoryInput: {
    flex: 1,
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterRegular',
    borderWidth: 1,
    borderColor: palette.separator,
  },
  addCategoryButton: {
    backgroundColor: palette.accent,
    borderRadius: 12,
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  addExpenseButton: {
    backgroundColor: palette.accent,
    borderRadius: 14,
    height: 52,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  addExpenseButtonDisabled: {
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: palette.surfaceOverlay,
    padding: 20,
  },
  modalContent: {
    backgroundColor: palette.surface,
    padding: 22,
    borderRadius: 20,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: palette.separator,
  },
  warningIcon: {
    marginBottom: 12,
  },
  warningTitle: {
    fontSize: 19,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
    marginBottom: 8,
  },
  modalText: {
    marginBottom: 18,
    fontSize: 14,
    fontFamily: 'InterRegular',
    textAlign: 'center',
    color: palette.textSecondary,
    lineHeight: 20,
  },
  renameLabel: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontFamily: 'InterSemiBold',
    color: palette.textSecondary,
    marginBottom: 8,
  },
  renameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
  },
  renameInput: {
    flex: 1,
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 14,
    fontFamily: 'InterRegular',
    color: palette.textPrimary,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  renameSaveButton: {
    backgroundColor: palette.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  renameSaveButtonText: {
    color: palette.onPrimary,
    fontSize: 14,
    fontFamily: 'InterBold',
  },
  modalDivider: {
    height: 1,
    backgroundColor: palette.separator,
    width: '100%',
    marginVertical: 18,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  modalButton: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  deleteButton: {
    backgroundColor: 'rgba(248, 113, 113, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.3)',
  },
  cancelButtonText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  deleteButtonText: {
    color: '#FF453A',
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  centeredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: palette.surfaceOverlay,
    padding: 20,
  },
  modalView: {
    backgroundColor: palette.surface,
    borderRadius: 22,
    padding: 22,
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  closeModalButton: {
    alignSelf: 'flex-end',
    padding: 6,
  },
  profileContent: {
    alignItems: 'center',
    marginVertical: 12,
  },
  profileTitle: {
    fontSize: 20,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
    marginTop: 10,
  },
  manageAccountButton: {
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    width: '100%',
    borderWidth: 1,
    borderColor: palette.separator,
  },
  manageAccountButtonText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterSemiBold',
    marginLeft: 10,
  },
  logoutButton: {
    backgroundColor: 'rgba(248, 113, 113, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.28)',
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    width: '100%',
  },
  logoutButtonText: {
    color: '#FF453A',
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  modalContainer1: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: palette.surfaceOverlay,
    padding: 16,
  },
  datePickerContent1: {
    backgroundColor: palette.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  closeButton: {
    backgroundColor: palette.primary,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    marginTop: 14,
    width: '100%',
    alignSelf: 'center'
  },
  closeButtonText: {
    fontFamily: 'InterBold',
    fontSize: 14,
    color: palette.onPrimary,
  },
  categoryHeaderWithInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  infoButton: {
    padding: 5,
    borderRadius: 8,
    backgroundColor: palette.surfaceElevated,
  },
  infoModalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: palette.surfaceOverlay,
    padding: 20,
  },
  infoModalContent: {
    backgroundColor: palette.surface,
    borderRadius: 20,
    padding: 22,
    width: '100%',
    maxWidth: 350,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  infoModalCloseButton: {
    alignSelf: 'flex-end',
    padding: 4,
    marginBottom: 4,
  },
  infoModalHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  infoModalTitle: {
    fontSize: 18,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
    marginTop: 8,
  },
  instructionsList: {
    marginBottom: 18,
  },
  instructionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  instructionText: {
    fontSize: 13,
    fontFamily: 'InterRegular',
    color: palette.textSecondary,
    marginLeft: 12,
    flex: 1,
  },
  instructionBold: {
    fontFamily: 'InterSemiBold',
    color: palette.textPrimary,
  },
  infoModalGotItButton: {
    backgroundColor: palette.primary,
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoModalGotItText: {
    color: palette.onPrimary,
    fontSize: 14,
    fontFamily: 'InterBold',
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  syncBannerOffline: {
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
    borderColor: 'rgba(251, 191, 36, 0.25)',
  },
  syncBannerOnline: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderColor: palette.separator,
  },
  syncBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  syncBannerText: {
    color: palette.textPrimary,
    fontSize: 12.5,
    fontFamily: 'InterSemiBold',
    flexShrink: 1,
  },
  syncNowBtn: {
    backgroundColor: palette.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginLeft: 8,
  },
  syncNowText: {
    color: palette.onPrimary,
    fontSize: 12,
    fontFamily: 'InterBold',
  },
  liveTotalPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    marginLeft: 8,
  },
  liveTotalText: {
    fontSize: 13,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
  },
  soundSettingRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 14,
  },
  soundSettingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  soundSettingLabel: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
}));
