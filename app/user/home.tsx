import React, { useState, useEffect, useCallback } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, Pressable, Modal, BackHandler, Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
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
  const [date, setDate] = useState<string>(() => {
    const istOffset = 5.5 * 60 * 60000;
    return new Date(new Date().getTime() + istOffset).toISOString().split('T')[0];
  });
  const [openModal, setOpenModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('upi');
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
          setRefreshAnalytics((prev) => !prev);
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
          <Text style={styles.categoryText}>{item.name}</Text>
        </TouchableOpacity>
      </ScaleDecorator>
    );
  }, [selectedCategory, lastTap]);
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
        size={24}
        color={paymentMethod === method ? '#fff' : '#888'}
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
  const isFormValid = amount && selectedCategory && !amountError && !categoryError;
  return (
    <GestureHandlerRootView style={styles.container}>
      <AppBar setProfileModalVisible={setProfileModalVisible} />
      {(isOffline || pendingSyncCount > 0) && (
        <View style={[styles.syncBanner, isOffline ? styles.syncBannerOffline : styles.syncBannerOnline]}>
          <View style={styles.syncBannerLeft}>
            <Ionicons
              name={isOffline ? 'cloud-offline-outline' : 'cloud-upload-outline'}
              size={16}
              color={isOffline ? '#FEAE65' : '#0ac7b8'}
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
      {!isBottomSheetOpen && (
        <Analytics refresh={refreshAnalytics} />
      )}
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
                  <Feather name="calendar" size={18} color="white" />
                  <Text style={styles.dateButtonText}>{date.replace(/\//g, '-')}</Text>
                </Pressable>
                <Pressable onPress={handleClose} style={styles.sheetCloseBtn} hitSlop={8}>
                  <Ionicons name="close" size={22} color="#A7A2C2" />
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
                  <MaterialIcons name={isAddingDescription ? 'close' : 'add'} size={15} color="#0ac7b8" />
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
                  placeholderTextColor="#666"
                  keyboardType="phone-pad"
                  value={amount}
                  onChangeText={(text) => {
                    setAmount(text);
                    validateAmount(text);
                  }}
                  onBlur={() => validateAmount(amount)}
                />
              </View>
              {amountError ? (
                <Text style={styles.errorText}>{amountError}</Text>
              ) : null}

              {isAddingDescription && (
                <>
                  <Text style={[styles.inputLabel, { marginTop: 10 }]}>Description (optional)</Text>
                  <View style={styles.descriptionInputContainer}>
                    <Ionicons name="document-text-outline" size={18} color="#0ac7b8" style={{ marginRight: 8 }} />
                    <TextInput
                      style={styles.descriptionInput}
                      placeholder="What was this for?"
                      placeholderTextColor="#666"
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
                    <Ionicons name="information-circle-outline" size={18} color="#0ac7b8" />
                  </TouchableOpacity>
                </View>
                {/* Minimal Add Category Toggle */}
                <TouchableOpacity
                  style={styles.newCategoryToggleBtn}
                  onPress={() => setIsCreatingCategory(!isCreatingCategory)}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name={isCreatingCategory ? 'close' : 'add'} size={15} color="#0ac7b8" />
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
                    placeholderTextColor="#666"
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
                      <ActivityIndicator color="white" size="small" />
                    ) : (
                      <MaterialIcons name="check" size={20} color="white" />
                    )}
                  </TouchableOpacity>
                </View>
              )}
              {isLoading ? (
                <ActivityIndicator color="#0ac7b8" size="small" style={styles.loadingIndicator} />
              ) : (
                <DraggableFlatList
                  data={categories}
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
                <ActivityIndicator color="white" size="small" />
              ) : (
                <>
                  <MaterialIcons name="add-circle-outline" size={24} color="white" />
                  <Text style={styles.buttonText}>Add Expense</Text>
                </>
              )}
            </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </GestureHandlerRootView>
      </Modal>
      {!isBottomSheetOpen && (
        <Pressable style={styles.AddExpenseButton} onPress={handleOpen}>
          <MaterialIcons name="add-circle-outline" size={24} color="white" />
          <Text style={styles.buttonText}>New Expense</Text>
        </Pressable>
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
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
            <MaterialIcons name="edit" size={40} color="#0ac7b8" style={styles.warningIcon} />
            <Text style={styles.warningTitle}>Manage Category</Text>
            <Text style={styles.renameLabel}>Rename "{categoryToDelete?.name}"</Text>
            <View style={styles.renameRow}>
              <TextInput
                style={styles.renameInput}
                placeholder="Category name"
                placeholderTextColor="#999"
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
                  <ActivityIndicator color="white" size="small" />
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
              <Ionicons name="close" size={24} color="#666" />
            </Pressable>
            <View style={styles.profileContent}>
              <Ionicons name="person-circle" size={64} color="#0ac7b8" />
              <Text style={styles.profileTitle}>Account</Text>
            </View>
            <TouchableOpacity
              style={styles.manageAccountButton}
              onPress={() => {
                setProfileModalVisible(false);
                router.push("/account");
              }}
            >
              <MaterialIcons name="settings" size={20} color="#333" />
              <Text style={styles.manageAccountButtonText}>Manage Account</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.manageAccountButton}
              onPress={() => {
                setProfileModalVisible(false);
                router.push("/automation");
              }}
            >
              <MaterialIcons name="refresh" size={20} color="#333" />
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
              <MaterialIcons name="build" size={20} color="#333" />
              <Text style={styles.manageAccountButtonText}>Tools (🚧🔜)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.manageAccountButton}
              onPress={() => {
                setProfileModalVisible(false);
                setTutorialVisible(true);
              }}
            >
              <MaterialIcons name="school" size={20} color="#333" />
              <Text style={styles.manageAccountButtonText}>App Tutorial</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={handleLogOut}
            >
              <MaterialIcons name="logout" size={20} color="white" />
              <Text style={styles.logoutButtonText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <AppTutorialModal
        visible={tutorialVisible}
        onClose={handleCloseTutorial}
      />
      {/* Date Picker Modal - UNCHANGED */}
      <Modal visible={openModal} transparent={true} animationType="slide">
        <View style={styles.modalContainer1}>
          <View style={styles.datePickerContent1}>
            <DatePicker
              mode="calendar"
              onSelectedChange={handleDateChange}
              selected={date}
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
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
            <View style={styles.infoModalHeader}>
              <Ionicons name="information-circle" size={32} color="#0ac7b8" />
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
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#171223',
  },
  icon: {
    marginHorizontal: 10,
    color: 'black',
    alignSelf: 'flex-end'
  },
  AppNameText: {
    color: 'white',
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: 2,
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
    backgroundColor: '#0ac7b8',
    borderRadius: 25,
    paddingVertical: 18,
    marginTop: 15,
    marginBottom: 25,
    marginHorizontal: 20,
    elevation: 8,
    shadowColor: '#0ac7b8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    gap: 8,
  },
  buttonText: {
    color: 'white',
    fontWeight: '600',
    fontSize: 18,
  },
  sheetModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheetKeyboardAvoid: {
    width: '100%',
    maxHeight: '90%',
  },
  sheetContainer: {
    backgroundColor: '#1a1529',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    maxHeight: '100%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    marginBottom: 8,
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
    color: 'white',
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  bottomSheetContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 20,
  },
  bottomSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(10, 199, 184, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(10, 199, 184, 0.3)',
    gap: 6,
  },
  dateButtonText: {
    color: '#0ac7b8',
    fontSize: 14,
    fontWeight: '600',
  },
  inputSection: {
    marginBottom: 16,
  },
  inputLabel: {
    color: 'white',
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 8,
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2a2438',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  inputError: {
    borderColor: '#ff4444',
  },
  currencySymbol: {
    color: '#0ac7b8',
    fontSize: 24,
    fontWeight: '600',
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    color: 'white',
    fontSize: 24,
    fontWeight: '500',
    padding: 0,
  },
  errorText: {
    color: '#ff4444',
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
  },
  paymentMethodsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    gap: 12,
  },
  paymentMethodButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 16,
    borderRadius: 16,
    gap: 8,
    flex: 1,
    justifyContent: 'center',
  },
  selectedPaymentMethod: {
    backgroundColor: '#0ac7b8',
  },
  paymentMethodText: {
    color: '#888',
    fontSize: 14,
    fontWeight: '500',
  },
  selectedPaymentMethodText: {
    color: 'white',
  },
  categoryScrollView: {
    maxHeight: 120,
  },
  categoryListContent: {
    gap: 8,
    paddingHorizontal: 4,
  },
  categoryPill: {
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 16,
    marginHorizontal: 4,
    minWidth: 80,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  selectedCategoryPill: {
    backgroundColor: '#0ac7b8',
    borderColor: '#0ac7b8',
  },
  categoryText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '500',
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
    backgroundColor: '#2a2438',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
  },
  descriptionInput: {
    flex: 1,
    color: 'white',
    fontSize: 15,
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
    backgroundColor: 'rgba(10, 199, 184, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    gap: 4,
  },
  newCategoryToggleText: {
    color: '#0ac7b8',
    fontSize: 12,
    fontWeight: '600',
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
    backgroundColor: '#2a2438',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    color: 'white',
    fontSize: 14,
  },
  addCategoryButton: {
    backgroundColor: '#0ac7b8',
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
    backgroundColor: '#0ac7b8',
    borderRadius: 20,
    paddingVertical: 18,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    elevation: 4,
    shadowColor: '#0ac7b8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    // paddingBottom:100,
  },
  addExpenseButtonDisabled: {
    backgroundColor: 'rgba(10, 199, 184, 0.4)',
    elevation: 0,
    shadowOpacity: 0,
    // paddingBottom:50,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  modalContent: {
    backgroundColor: 'white',
    padding: 24,
    borderRadius: 20,
    width: '85%',
    alignItems: 'center',
  },
  warningIcon: {
    marginBottom: 16,
  },
  warningTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  modalText: {
    marginBottom: 24,
    fontSize: 16,
    textAlign: 'center',
    color: '#666',
    lineHeight: 22,
  },
  renameLabel: {
    alignSelf: 'flex-start',
    fontSize: 13,
    fontWeight: '500',
    color: '#666',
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
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 15,
    color: '#333',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  renameSaveButton: {
    backgroundColor: '#0ac7b8',
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  renameSaveButtonText: {
    color: 'white',
    fontSize: 15,
    fontWeight: '600',
  },
  modalDivider: {
    height: 1,
    backgroundColor: '#eee',
    width: '100%',
    marginVertical: 18,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#f5f5f5',
  },
  deleteButton: {
    backgroundColor: '#ff4444',
  },
  cancelButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '500',
  },
  deleteButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '500',
  },
  centeredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalView: {
    margin: 20,
    backgroundColor: 'white',
    borderRadius: 24,
    padding: 24,
    width: '85%',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  closeModalButton: {
    alignSelf: 'flex-end',
    padding: 8,
  },
  profileContent: {
    alignItems: 'center',
    marginVertical: 20,
  },
  profileTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#333',
    marginTop: 12,
  },
  manageAccountButton: {
    backgroundColor: '#f0f0f0',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    // gap: 8,
    marginTop: 20,
  },
  manageAccountButtonText: {
    color: '#333', // Darker text color
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 10, // Space between icon and text
  },
  logoutButton: {
    backgroundColor: '#ff4444',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
  },
  logoutButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '500',
  },
  // Date picker modal styles - UNCHANGED
  modalContainer1: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  datePickerContent1: {
    backgroundColor: 'white',
    marginHorizontal: 20,
    borderRadius: 10,
    paddingBottom: 10
  },
  closeButton: {
    backgroundColor: '#0ac7b8',
    padding: 15,
    alignItems: 'center',
    borderRadius: 25,
    marginTop: 20,
    width: '50%',
    alignSelf: 'center'
  },
  closeButtonText: {
    fontWeight: '500',
    fontSize: 17,
    letterSpacing: 2,
  },
  categoryHeaderWithInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  infoButton: {
    padding: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(10, 199, 184, 0.1)',
  },
  infoModalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  },
  infoModalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 24,
    width: '85%',
    maxWidth: 350,
  },
  infoModalCloseButton: {
    alignSelf: 'flex-end',
    padding: 4,
    marginBottom: 8,
  },
  infoModalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  infoModalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginTop: 8,
  },
  instructionsList: {
    marginBottom: 24,
  },
  instructionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    marginBottom: 8,
  },
  instructionText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 12,
    flex: 1,
  },
  instructionBold: {
    fontWeight: '600',
    color: '#333',
  },
  infoModalGotItButton: {
    backgroundColor: '#0ac7b8',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  infoModalGotItText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  syncBannerOffline: {
    backgroundColor: 'rgba(254, 174, 101, 0.12)',
    borderColor: 'rgba(254, 174, 101, 0.35)',
  },
  syncBannerOnline: {
    backgroundColor: 'rgba(10, 199, 184, 0.12)',
    borderColor: 'rgba(10, 199, 184, 0.35)',
  },
  syncBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  syncBannerText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '500',
    flexShrink: 1,
  },
  syncNowBtn: {
    backgroundColor: '#0ac7b8',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginLeft: 8,
  },
  syncNowText: {
    color: '#171223',
    fontSize: 12,
    fontWeight: '700',
  },
});
