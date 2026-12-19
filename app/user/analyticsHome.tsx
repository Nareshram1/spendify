import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Modal,
  Text,
  Pressable,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  GestureResponderEvent,
  Alert,
} from 'react-native';
import DatePicker from 'react-native-modern-datepicker';
import { getValueFor } from '@/utils/secureStore';
import { router } from 'expo-router';
import { Feather, Ionicons, MaterialIcons } from '@expo/vector-icons'; // Import MaterialIcons for the aggregation icon
import ExpenseActionModal from '../components/ExpenseActionModal';
import BudgetInputModal from '../components/BudgetInputModal';
import IndividualExpensesModal from '../components/IndividualExpensesModal';
import {
  ExpenseService,
  UserService,
  loadStoredCategories,
  type AggregatedExpense,
  type Expense,
  type FetchExpensesForDateResult,
} from '@/utils/database';
import {
  getUpcomingRecurringExpensesForMonth,
  processRecurringExpenses,
} from '@/utils/recurringExpenseProcessor';
import { type UpcomingRecurringItem } from '@/utils/recurringExpenseTypes';

interface AnalyticsProp {
  refresh: boolean;
}

const { width } = Dimensions.get('window');

const AnalyticsHome: React.FC<AnalyticsProp> = ({ refresh }) => {
  const [isDatePickerModalVisible, setIsDatePickerModalVisible] = useState<boolean>(false);
  const [isBudgetModalVisible, setIsBudgetPickerModalVisible] = useState(false);
  const [isIndividualExpensesModalVisible, setIsIndividualExpensesModalVisible] = useState(false);
  const [selectedAggregatedExpense, setSelectedAggregatedExpense] =
    useState<AggregatedExpense | null>(null);

  const [userID, setUserID] = useState<string>('');
  const [aggregatedExpenses, setAggregatedExpenses] = useState<AggregatedExpense[]>([]);
  const [totalDailyExpense, setTotalDailyExpense] = useState<number>(0);
  const [budget, setBudget] = useState<number>(0);
  const [monthExpense, setMonthExpense] = useState<number>(0);
  const [remainingBudget, setRemainingBudget] = useState(0);
  const [isOverBudget, setIsOverBudget] = useState(false);
  const [upcomingRecurringTotal, setUpcomingRecurringTotal] = useState<number>(0);
  const [upcomingRecurringItems, setUpcomingRecurringItems] = useState<UpcomingRecurringItem[]>([]);
  const [projectedRemainingBudget, setProjectedRemainingBudget] = useState<number>(0);
  const [isProjectedOverBudget, setIsProjectedOverBudget] = useState<boolean>(false);
  const [categories, setCategories] = useState<{ id: string | number; name: string }[]>([]);
  const [date, setDate] = useState<string>(() => {
    const istOffset = 5.5 * 60 * 60000;
    return new Date(new Date().getTime() + istOffset).toISOString().split('T')[0];
  });
  const [tempSelectedDate, setTempSelectedDate] = useState(date);

  const handleDateSelect = (selectedDate: string) => {
    setTempSelectedDate(selectedDate);
  };

  const confirmDateSelection = () => {
    setDate(tempSelectedDate);
    setIsDatePickerModalVisible(false);
  };

  // --- Initial User ID Fetch ---
  useEffect(() => {
    const getUserID = async () => {
      const storedEmail = await getValueFor('user_email');
      const storedUserId = await getValueFor('user_id');

      if (!storedEmail && !storedUserId) {
        router.replace('/');
      }
      if (storedUserId) {
        setUserID(storedUserId);
      }
    };
    getUserID();
  }, []);

  // --- Expense Fetching Functions (Memoized) ---
  const fetchExpensesForDate = useCallback(
    async (selectedDate: string): Promise<FetchExpensesForDateResult> => {
      return await ExpenseService.fetchExpensesForDate(userID, selectedDate);
    },
    [userID]
  );

  const fetchTotalExpenseForMonth = useCallback(async (): Promise<number> => {
    return await ExpenseService.fetchTotalExpenseForMonth(userID);
  }, [userID]);

  // --- Budget Fetching Function (Memoized) ---
  const getUserBudget = useCallback(async () => {
    if (!userID) {
      console.warn('userID not set, cannot fetch budget.');
      return;
    }
    const budgetAmount = await UserService.getUserBudget(userID);
    setBudget(budgetAmount);
  }, [userID]);

  // --- Consolidated Data Fetching Function ---
  const fetchData = useCallback(async () => {
    if (userID) {
      // 1. Process any due recurring expenses first
      try {
        await processRecurringExpenses(userID);
      } catch (err) {
        console.warn('Error processing recurring expenses:', err);
      }

      // 2. Fetch daily expenses
      const result: FetchExpensesForDateResult = await fetchExpensesForDate(date);
      setAggregatedExpenses(result.expenses);
      setTotalDailyExpense(result.total);

      // 3. Fetch monthly expenses
      const totalMonthExpense = await fetchTotalExpenseForMonth();
      setMonthExpense(totalMonthExpense);

      // 4. Fetch budget
      await getUserBudget();

      // 5. Fetch upcoming recurring expenses for current month
      try {
        const upcoming = await getUpcomingRecurringExpensesForMonth(userID);
        setUpcomingRecurringTotal(upcoming.totalUpcoming);
        setUpcomingRecurringItems(upcoming.items);
      } catch (err) {
        console.warn('Error fetching upcoming recurring expenses:', err);
      }

      // 6. Load categories for category name mapping
      try {
        const storedCats = await loadStoredCategories();
        if (storedCats) {
          setCategories(storedCats);
        }
      } catch (err) {
        console.warn('Error loading categories:', err);
      }
    }
  }, [userID, date, fetchExpensesForDate, fetchTotalExpenseForMonth, getUserBudget]);

  // --- Effect to call fetchData on initial load and when dependencies change ---
  useEffect(() => {
    fetchData();
  }, [userID, refresh, date, fetchData]);

  // --- Budget Calculation Effect ---
  useEffect(() => {
    const calculatedRemainingBudget = budget - monthExpense;
    setRemainingBudget(calculatedRemainingBudget);
    setIsOverBudget(calculatedRemainingBudget < 0);

    const calculatedProjected = budget - (monthExpense + upcomingRecurringTotal);
    setProjectedRemainingBudget(calculatedProjected);
    setIsProjectedOverBudget(calculatedProjected < 0);
  }, [budget, monthExpense, upcomingRecurringTotal]);

  // --- Handlers ---
  const handleCloseIndividualExpensesModal = () => {
    setIsIndividualExpensesModalVisible(false);
    setSelectedAggregatedExpense(null);
    fetchData();
  };

  const handleLongPressAggregatedExpense = (aggregatedExpense: AggregatedExpense) => {
    setSelectedAggregatedExpense(aggregatedExpense);
    setIsIndividualExpensesModalVisible(true);
  };

  useEffect(() => {
    console.log('date picker modal', isDatePickerModalVisible);
  }, [isDatePickerModalVisible]);

  const handleSaveBudget = async (newBudget: number) => {
    const success = await UserService.updateUserBudget(userID, newBudget);
    if (success) {
      setBudget(newBudget); 
      setIsBudgetPickerModalVisible(false); 
    } else {
      Alert.alert('Save Failed', 'Could not save budget. Please try again.');
    }
  };

  const spentPercent = budget > 0 ? Math.min((monthExpense / budget) * 100, 100) : 0;
  const totalCommittedPercent = budget > 0
    ? Math.min(((monthExpense + upcomingRecurringTotal) / budget) * 100, 100)
    : 0;
  const upcomingPercent = Math.max(0, totalCommittedPercent - spentPercent);

  return (
    <View style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => setIsBudgetPickerModalVisible(true)}>
          <View>
            <View style={styles.budgetHeaderTitleRow}>
              <Text style={styles.headerTitle}>Budget Remaining</Text>
              <Ionicons name="information-circle-outline" size={17} color="#0ac7b8" />
            </View>

            {/* Current Remaining Budget */}
            <Text
              style={[
                styles.budgetInfoValue,
                isOverBudget ? styles.overBudget : styles.underBudget,
              ]}
            >
              ₹{Math.abs(remainingBudget).toFixed(2)}
              {isOverBudget ? ' Over' : ' Left'}
            </Text>

            {/* Upcoming Recurring Indicator */}
            {upcomingRecurringTotal > 0 && (
              <View style={styles.projectedBudgetBadge}>
                <MaterialIcons
                  name="autorenew"
                  size={12}
                  color={isProjectedOverBudget ? '#FF8E53' : 'rgba(255,255,255,0.75)'}
                />
                <Text
                  style={[
                    styles.projectedBudgetText,
                    isProjectedOverBudget && styles.projectedBudgetOverText,
                  ]}
                >
                  ~₹{Math.abs(projectedRemainingBudget).toFixed(0)}{' '}
                  {isProjectedOverBudget ? 'over' : 'left'} after recurring
                </Text>
              </View>
            )}

            {/* Progress Bar with Solid Fill & Recurring Pseudo-Fill */}
            {budget > 0 && (
              <View style={styles.progressBarContainer}>
                {/* 1. Solid fill for already logged expenses */}
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${spentPercent}%` as any,
                      backgroundColor: isOverBudget ? '#FF6B6B' : '#0ac7b8',
                    },
                  ]}
                />
                {/* 2. Pseudo-fill for upcoming recurring expenses */}
                {upcomingPercent > 0 && (
                  <View
                    style={[
                      styles.progressBarPseudoFill,
                      {
                        width: `${upcomingPercent}%` as any,
                        backgroundColor: isProjectedOverBudget
                          ? 'rgba(255, 142, 83, 0.75)'
                          : 'rgba(10, 199, 184, 0.45)',
                      },
                    ]}
                  />
                )}
              </View>
            )}

            {/* Progress Bar Legend when upcoming recurring exists */}
            {/* {budget > 0 && upcomingRecurringTotal > 0 && (
              <View style={styles.progressLegendRow}>
                <View style={styles.progressLegendItem}>
                  <View
                    style={[
                      styles.progressLegendDot,
                      { backgroundColor: isOverBudget ? '#FF6B6B' : '#0ac7b8' },
                    ]}
                  />
                  <Text style={styles.progressLegendText}>Spent</Text>
                </View>
                <View style={styles.progressLegendItem}>
                  <View
                    style={[
                      styles.progressLegendDot,
                      {
                        backgroundColor: isProjectedOverBudget
                          ? 'rgba(255, 142, 83, 0.85)'
                          : 'rgba(10, 199, 184, 0.65)',
                      },
                    ]}
                  />
                  <Text style={styles.progressLegendText}>
                    Recurring (₹{upcomingRecurringTotal.toFixed(0)})
                  </Text>
                </View>
              </View>
            )} */}
          </View>
        </Pressable>
        <Pressable
          onPress={() => {
            setIsDatePickerModalVisible(true);
            console.log('date picker');
          }}
          style={styles.headerContent}
        >
          <Feather name="calendar" size={28} color="white" />
        </Pressable>
      </View>

      {/* Date Picker Modal */}
      <Modal visible={isDatePickerModalVisible} transparent={true} animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.datePickerModal}>
            <DatePicker
              mode="calendar"
              onSelectedChange={handleDateSelect}
              selected={tempSelectedDate}
              options={{
                backgroundColor: 'white',
                textHeaderColor: '#6A11CB',
                selectedTextColor: 'white',
                mainColor: '#6A11CB',
              }}
            />
            <View style={styles.modalButtonContainer}>
              <Pressable onPress={confirmDateSelection} style={styles.modalCloseButton}>
                <Text style={styles.modalCloseButtonText}>Confirm</Text>
              </Pressable>
              <Pressable
                onPress={() => setIsDatePickerModalVisible(false)}
                style={styles.modalCloseButtonOG}
              >
                <Text style={styles.modalCloseButtonText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Budget Input Modal */}
      <BudgetInputModal
        isVisible={isBudgetModalVisible}
        onClose={() => setIsBudgetPickerModalVisible(false)}
        currentBudget={budget}
        onSaveBudget={handleSaveBudget}
        monthExpense={monthExpense}
        upcomingRecurring={upcomingRecurringTotal}
        upcomingItems={upcomingRecurringItems}
        categories={categories}
      />

      {/* Individual Expenses Modal - NEW */}
      {selectedAggregatedExpense && (
        <IndividualExpensesModal
          visible={isIndividualExpensesModalVisible}
          category={selectedAggregatedExpense.category}
          individualExpenses={selectedAggregatedExpense.individualExpenses}
          onClose={handleCloseIndividualExpensesModal}
          onRefresh={fetchData}
          userID={userID}
        />
      )}

      {/* Expense List (now showing aggregated items) */}
      <FlatList
        data={aggregatedExpenses}
        keyExtractor={(item) => item.category}
        ListHeaderComponent={() =>
          aggregatedExpenses.length > 0 && (
            <View style={styles.listHeader}>
              <Text style={styles.listHeaderText}>Category</Text>
              <Text style={styles.listHeaderText}>Total Amount</Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            onLongPress={() => handleLongPressAggregatedExpense(item)}
            style={styles.listItem}
          >
            <View style={styles.itemCategoryContainer}>
              <Text style={styles.itemCategoryText} numberOfLines={1}>
                {item.category ?? 'Unknown'}
              </Text>
              {item.individualExpenses && item.individualExpenses.length > 1 && (
                <MaterialIcons name="layers" size={16} color="rgba(255,255,255,0.7)" style={styles.aggregatedIcon} />
              )}
            </View>
            <Text style={styles.itemText}>₹{item.totalAmount.toFixed(2)}</Text>
          </TouchableOpacity>
        )}
        ListFooterComponent={() => (
          <View style={styles.footer}>
            {totalDailyExpense > 0 ? (
              <Text style={styles.footerText}>Total: ₹{totalDailyExpense.toFixed(0)}</Text>
            ) : (
              <Text style={styles.footerText}>No Expenses on this day</Text>
            )}
          </View>
        )}
        contentContainerStyle={styles.listContainer}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingTop: 50,
    
  },
  header: {
    paddingHorizontal: 20,
    marginBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 16,
    marginBottom: 5,
  },
  budgetHeaderTitleRow: {
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    marginBottom: 4,
  },
  projectedBudgetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
    marginBottom: 2,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 6,
  },
  projectedBudgetText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.75)',
    fontWeight: '500',
  },
  projectedBudgetOverText: {
    color: '#FFB890',
  },
  budgetInfoValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'white',
  },
  remainingText: {
    fontSize: 14,
    color: '#C0C0C0',
  },
  underBudget: {
    color: '#D4EDDA',
  },
  overBudget: {
    color: '#F8D7DA',
  },
  monthExpenseText: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  datePickerModal: {
    width: width * 0.9,
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  modalButtonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 20,
  },
  modalCloseButton: {
    backgroundColor: '#0ac7b8',
    padding: 12,
    borderRadius: 25,
    // marginTop: 10,
    alignSelf: 'center',
    flex: 1,
    marginHorizontal: 5,
    alignItems: 'center',
  },
  modalCloseButtonOG: {
    backgroundColor: '#aaa',
    padding: 12,
    borderRadius: 25,
    // marginTop: 10,
    alignSelf: 'center',
    flex: 1,
    marginHorizontal: 5,
    alignItems: 'center',
  },
  modalCloseButtonText: {
    color: 'white',
    textAlign: 'center',
    fontWeight: 'bold',
    fontFamily: 'InterRegular',
  },
  listContainer: {
    paddingHorizontal: 5,
    paddingBottom: 16,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 10,
    marginBottom: 10,
  },
  listHeaderText: {
    flex: 1,
    textAlign: 'center',
    color: 'white',
    fontWeight: 'bold',
  },
  listItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'transparent',
  },
  itemCategoryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  itemCategoryText: {
    flexShrink: 1,
    textAlign: 'center',
    color: 'white',
    fontFamily: 'InterRegular',
    fontSize: 15,
  },
  itemText: {
    flex: 1,
    textAlign: 'center',
    color: 'white',
    fontFamily: 'InterRegular',
    fontSize: 15,
  },
  aggregatedIcon: {
    // marginHorizontal:2,
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 3,
    marginTop: 6,
    width: 170,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  progressBarFill: {
    height: 6,
    borderRadius: 3,
  },
  progressBarPseudoFill: {
    height: 6,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(23, 18, 35, 0.6)',
  },
  progressLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  progressLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  progressLegendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  progressLegendText: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.55)',
  },
  footer: {
    marginTop: 10,
    paddingVertical: 15,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 10,
  },
  footerText: {
    textAlign: 'center',
    color: 'white',
    fontWeight: 'bold',
  },
});

export default AnalyticsHome;