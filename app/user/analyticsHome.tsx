import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Modal,
  Text,
  Pressable,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from 'react-native';
import DatePicker from 'react-native-modern-datepicker';
import { getValueFor } from '@/utils/secureStore';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import ExpenseActionModal from '../components/ExpenseActionModal';
import BudgetInputModal from '../components/BudgetInputModal';
import { refreshExpenseWidgets } from '@/utils/expenseWidgets';
import IndividualExpensesModal from '../components/IndividualExpensesModal';
import {
  ExpenseService,
  UserService,
  loadStoredCategories,
  type AggregatedExpense,
  type FetchExpensesForDateResult,
} from '@/utils/database';
import { getUpcomingRecurringExpensesForMonth } from '@/utils/recurringExpenseProcessor';
import { type UpcomingRecurringItem } from '@/utils/recurringExpenseTypes';
import { useActiveDate } from '@/hooks/useActiveDate';
import { useAppTheme } from '@/hooks/useAppTheme';
import { AnimatedEntrance, AnimatedProgressBar, AnimatedPressable, AnimatedValuePulse } from '../components/AnimatedPrimitives';

interface AnalyticsProp {
  refresh: boolean;
  userID?: string;
}

const AnalyticsHome: React.FC<AnalyticsProp> = ({ refresh, userID: propUserID }) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const { palette } = useAppTheme();
  const [isDatePickerModalVisible, setIsDatePickerModalVisible] = useState<boolean>(false);
  const [isBudgetModalVisible, setIsBudgetPickerModalVisible] = useState(false);
  const [isIndividualExpensesModalVisible, setIsIndividualExpensesModalVisible] = useState(false);
  const [selectedAggregatedExpense, setSelectedAggregatedExpense] =
    useState<AggregatedExpense | null>(null);

  const [userID, setUserID] = useState<string>(propUserID || '');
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
  const modalDidChangeRef = useRef(false);

  const {
    todayKey,
    selectedDate: date,
    setSelectedDate: setDate,
    jumpToToday,
    isToday,
  } = useActiveDate({
    format: 'dash',
  });
  const [tempSelectedDate, setTempSelectedDate] = useState(date);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (propUserID && propUserID !== userID) {
      setUserID(propUserID);
    }
  }, [propUserID, userID]);

  useEffect(() => {
    setTempSelectedDate(date);
  }, [date]);

  const handlePrevDay = () => {
    const d = new Date(date + 'T00:00:00.000Z');
    d.setUTCDate(d.getUTCDate() - 1);
    setDate(d.toISOString().slice(0, 10));
  };

  const handleNextDay = () => {
    const d = new Date(date + 'T00:00:00.000Z');
    d.setUTCDate(d.getUTCDate() + 1);
    const next = d.toISOString().slice(0, 10);
    if (next <= todayKey) {
      setDate(next);
    }
  };

  const handleDateSelect = (selectedDate: string) => {
    setTempSelectedDate(selectedDate);
  };

  const confirmDateSelection = () => {
    setDate(tempSelectedDate);
    setIsDatePickerModalVisible(false);
  };

  // Only read SecureStore if userID was not supplied as a prop
  useEffect(() => {
    if (propUserID) return;
    const getUserID = async () => {
      const storedEmail = await getValueFor('user_email');
      const storedUserId = await getValueFor('user_id');

      if (!storedEmail && !storedUserId) {
        router.replace('/');
        return;
      }
      if (storedUserId) {
        setUserID(storedUserId);
      }
    };
    getUserID();
  }, [propUserID]);

  // Parallelized data fetch (no sequential waterfall!)
  const fetchData = useCallback(async () => {
    if (!userID) return;

    const [dailyRes, totalMonthRes, budgetRes, upcomingRes, storedCats] = await Promise.all([
      ExpenseService.fetchExpensesForDate(userID, date),
      ExpenseService.fetchTotalExpenseForMonth(userID),
      UserService.getUserBudget(userID),
      getUpcomingRecurringExpensesForMonth(userID).catch((err) => {
        console.warn('Error fetching upcoming recurring expenses:', err);
        return null;
      }),
      loadStoredCategories().catch((err) => {
        console.warn('Error loading categories:', err);
        return null;
      }),
    ]);

    setAggregatedExpenses((dailyRes as FetchExpensesForDateResult).expenses);
    setTotalDailyExpense((dailyRes as FetchExpensesForDateResult).total);
    setMonthExpense(totalMonthRes);
    setBudget(budgetRes);
    if (upcomingRes) {
      setUpcomingRecurringTotal(upcomingRes.totalUpcoming);
      setUpcomingRecurringItems(upcomingRes.items);
    }
    if (storedCats) {
      setCategories(storedCats);
    }
  }, [userID, date]);

  useEffect(() => {
    fetchData();
  }, [userID, refresh, date, fetchData]);

  useEffect(() => {
    const calculatedRemainingBudget = budget - monthExpense;
    setRemainingBudget(calculatedRemainingBudget);
    setIsOverBudget(calculatedRemainingBudget < 0);

    const calculatedProjected = budget - (monthExpense + upcomingRecurringTotal);
    setProjectedRemainingBudget(calculatedProjected);
    setIsProjectedOverBudget(calculatedProjected < 0);
  }, [budget, monthExpense, upcomingRecurringTotal]);

  const handleCloseIndividualExpensesModal = () => {
    setIsIndividualExpensesModalVisible(false);
    setSelectedAggregatedExpense(null);
    if (modalDidChangeRef.current) {
      modalDidChangeRef.current = false;
      fetchData();
    }
  };

  const handleModalRefresh = useCallback(() => {
    modalDidChangeRef.current = true;
    fetchData();
  }, [fetchData]);

  const handleLongPressAggregatedExpense = (aggregatedExpense: AggregatedExpense) => {
    modalDidChangeRef.current = false;
    setSelectedAggregatedExpense(aggregatedExpense);
    setIsIndividualExpensesModalVisible(true);
  };

  const handleSaveBudget = async (newBudget: number) => {
    const success = await UserService.updateUserBudget(userID, newBudget);
    if (success) {
      setBudget(newBudget);
      refreshExpenseWidgets(userID);
      setIsBudgetPickerModalVisible(false);
    } else {
      Alert.alert('Save Failed', 'Could not save budget. Please try again.');
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchData();
    } finally {
      setRefreshing(false);
    }
  }, [fetchData]);

  const formatFriendlyDate = (dateStr: string): string => {
    if (dateStr === todayKey) return 'Today';
    const yesterday = new Date(todayKey + 'T00:00:00.000Z');
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    if (dateStr === yesterday.toISOString().slice(0, 10)) return 'Yesterday';
    const d = new Date(dateStr + 'T00:00:00.000Z');
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  const spentPercent = budget > 0 ? Math.min((monthExpense / budget) * 100, 100) : 0;
  const totalCommittedPercent = budget > 0
    ? Math.min(((monthExpense + upcomingRecurringTotal) / budget) * 100, 100)
    : 0;
  const upcomingPercent = Math.max(0, totalCommittedPercent - spentPercent);
  const totalEntryCount = aggregatedExpenses.reduce(
    (sum, item) => sum + (item.individualExpenses?.length || 1),
    0
  );

  return (
    <View style={[styles.safeArea, { backgroundColor: palette.bg }]}>
      {/* Elevated Budget Hero Card */}
      <View style={styles.header}>
        <AnimatedEntrance index={0} offsetY={8}>
          <AnimatedPressable
            onPress={() => setIsBudgetPickerModalVisible(true)}
            scaleTo={0.985}
            style={[
              styles.budgetHero,
              {
                backgroundColor: palette.surface,
                borderColor: palette.separator,
              },
            ]}
          >
            <View style={styles.heroCompactTop}>
              <View style={styles.heroCompactLeft}>
                <Text style={[styles.headerTitle, { color: palette.textSecondary }]}>
                  {isOverBudget ? 'Over budget' : 'Left this month'}
                </Text>
                <AnimatedValuePulse valueKey={remainingBudget}>
                  <Text
                    style={[
                      styles.budgetInfoValue,
                      { color: isOverBudget ? palette.danger : palette.textPrimary },
                    ]}
                  >
                    ₹{Math.abs(remainingBudget).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </Text>
                </AnimatedValuePulse>
              </View>
              <View style={[styles.heroBadge, { backgroundColor: isOverBudget ? palette.dangerSoft : palette.accentSoft }]}>
                <Text style={[styles.heroBadgeText, { color: isOverBudget ? palette.danger : palette.accent }]}>
                  {budget > 0 ? `${Math.round(spentPercent)}% used` : 'Set budget'}
                </Text>
              </View>
            </View>

            <View style={styles.budgetMetaRow}>
              <Text style={[styles.remainingText, { color: palette.textSecondary }]}>
                ₹{monthExpense.toLocaleString('en-IN', { maximumFractionDigits: 0 })} spent
                {budget > 0 ? ` / ₹${budget.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : ' · Tap to set'}
              </Text>
              {upcomingRecurringTotal > 0 && (
                <Text
                  style={[
                    styles.projectedBudgetText,
                    { color: isProjectedOverBudget ? palette.warning : palette.textMuted },
                  ]}
                >
                  ₹{Math.abs(projectedRemainingBudget).toFixed(0)} after bills
                </Text>
              )}
            </View>

            {budget > 0 && (
              <View style={styles.progressWrap}>
                <AnimatedProgressBar
                  percent={spentPercent}
                  color={isOverBudget ? palette.danger : palette.accent}
                  trackColor={palette.surfaceElevated}
                  upcomingPercent={upcomingPercent}
                  upcomingColor={isProjectedOverBudget ? palette.warningSoft : palette.separator}
                  dividerColor={palette.surface}
                  height={4}
                />
              </View>
            )}
          </AnimatedPressable>
        </AnimatedEntrance>

        {/* Clean Day Switcher Bar */}
        <View style={[styles.daySwitcherRow, { borderBottomColor: palette.separator }]}>
          <View style={styles.dayNavGroup}>
            <Pressable
              onPress={handlePrevDay}
              style={styles.dayChevronBtn}
              hitSlop={8}
            >
              <Ionicons name="chevron-back" size={18} color={palette.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => setIsDatePickerModalVisible(true)}
              style={styles.dayLabelBtn}
              hitSlop={6}
            >
              <Text style={[styles.dayLabelText, { color: palette.textPrimary }]}>
                {formatFriendlyDate(date)}
              </Text>
            </Pressable>
            <Pressable
              onPress={handleNextDay}
              style={[styles.dayChevronBtn, isToday && { opacity: 0.25 }]}
              disabled={isToday}
              hitSlop={8}
            >
              <Ionicons name="chevron-forward" size={18} color={palette.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.daySummaryRight}>
            {!isToday && (
              <Pressable
                onPress={jumpToToday}
                style={[styles.todayJumpBtn, { backgroundColor: palette.accentSoft }]}
                hitSlop={6}
              >
                <Text style={[styles.todayJumpText, { color: palette.accent }]}>Today</Text>
              </Pressable>
            )}
            <AnimatedValuePulse valueKey={totalDailyExpense}>
              <Text style={[styles.dayTotalText, { color: palette.textPrimary }]}>
                ₹{totalDailyExpense.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </Text>
            </AnimatedValuePulse>
          </View>
        </View>
      </View>

      {/* Date Picker Modal */}
      <Modal visible={isDatePickerModalVisible} transparent={true} animationType="fade">
        <View style={[styles.modalOverlay, { backgroundColor: palette.surfaceOverlay }]}>
          <View style={[styles.datePickerModal, { backgroundColor: palette.surface }]}>
            <DatePicker
              mode="calendar"
              onSelectedChange={handleDateSelect}
              selected={tempSelectedDate}
              options={{
                backgroundColor: palette.surface,
                textHeaderColor: palette.textPrimary,
                textDefaultColor: palette.textPrimary,
                textSecondaryColor: palette.textSecondary,
                selectedTextColor: palette.onAccent,
                mainColor: palette.accent,
                borderColor: palette.separator,
              }}
            />
            <View style={styles.modalButtonContainer}>
              <Pressable
                onPress={() => setIsDatePickerModalVisible(false)}
                style={[styles.modalCloseButtonOG, { backgroundColor: palette.surfaceElevated }]}
              >
                <Text style={[styles.modalCancelButtonText, { color: palette.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={confirmDateSelection}
                style={[styles.modalCloseButton, { backgroundColor: palette.accent }]}
              >
                <Text style={[styles.modalCloseButtonText, { color: palette.onAccent }]}>Apply date</Text>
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

      {/* Individual Expenses Modal */}
      {selectedAggregatedExpense && (
        <IndividualExpensesModal
          visible={isIndividualExpensesModalVisible}
          category={selectedAggregatedExpense.category}
          individualExpenses={selectedAggregatedExpense.individualExpenses}
          onClose={handleCloseIndividualExpensesModal}
          onRefresh={handleModalRefresh}
          userID={userID}
        />
      )}

      {/* Expense List */}
      <FlatList
        data={aggregatedExpenses}
        keyExtractor={(item) => item.category}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.accent}
            colors={[palette.accent]}
            progressBackgroundColor={palette.surface}
          />
        }
        ListHeaderComponent={() =>
          aggregatedExpenses.length > 0 ? (
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionHeaderTitle, { color: palette.textSecondary }]}>
                {totalEntryCount} {totalEntryCount === 1 ? 'entry' : 'entries'}
              </Text>
              <Text style={[styles.sectionHeaderHint, { color: palette.textMuted }]}>
                Tap to edit
              </Text>
            </View>
          ) : null
        }
        renderItem={({ item, index }) => {
          const isFirst = index === 0;
          const isLast = index === aggregatedExpenses.length - 1;
          return (
            <AnimatedEntrance index={index} delayMs={30} offsetY={8}>
              <TouchableOpacity
                onPress={() => handleLongPressAggregatedExpense(item)}
                onLongPress={() => handleLongPressAggregatedExpense(item)}
                activeOpacity={0.68}
                style={[
                  styles.listItem,
                  { backgroundColor: palette.surface },
                  isFirst && styles.listItemFirst,
                  isLast && styles.listItemLast,
                  !isLast && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: palette.separator,
                  },
                ]}
              >
                <View style={styles.itemCategoryContainer}>
                  <View style={[styles.categoryDot, { backgroundColor: palette.accentSoft }]}>
                    <Text style={[styles.categoryInitial, { color: palette.accent }]}>
                      {(item.category || '?').charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <Text
                    style={[styles.itemCategoryText, { color: palette.textPrimary }]}
                    numberOfLines={1}
                  >
                    {item.category ?? 'Unknown'}
                  </Text>
                  {item.individualExpenses && item.individualExpenses.length > 1 && (
                    <Text
                      style={[
                        styles.itemCountBadge,
                        { backgroundColor: palette.surfaceElevated, color: palette.textSecondary },
                      ]}
                    >
                      {item.individualExpenses.length}
                    </Text>
                  )}
                </View>
                <Text style={[styles.itemText, { color: palette.textPrimary }]}>
                  ₹{item.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </Text>
              </TouchableOpacity>
            </AnimatedEntrance>
          );
        }}
        ListEmptyComponent={() => (
          <AnimatedEntrance index={1} style={styles.emptyCard}>
            <View style={[styles.emptyIconCircle, { backgroundColor: palette.surface }]}>
              <Ionicons name="receipt-outline" size={28} color={palette.textMuted} />
            </View>
            <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>Nothing logged</Text>
            <Text style={[styles.emptySub, { color: palette.textMuted }]}>
              {isToday ? 'Tap Add expense below to start tracking today.' : 'No expenses recorded on this date.'}
            </Text>
          </AnimatedEntrance>
        )}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
};

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  header: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 10,
  },
  budgetHero: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  heroCompactTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  heroCompactLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    flexShrink: 1,
  },
  headerTitle: {
    color: palette.textSecondary,
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  heroBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  heroBadgeText: {
    fontSize: 10.5,
    fontFamily: 'InterBold',
  },
  budgetInfoValue: {
    fontSize: 22,
    fontFamily: 'InterBold',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  budgetMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  remainingText: {
    fontSize: 12,
    color: palette.textSecondary,
    fontFamily: 'InterRegular',
  },
  projectedBudgetText: {
    fontSize: 11.5,
    color: palette.textSecondary,
    fontFamily: 'InterSemiBold',
  },
  progressWrap: {
    marginTop: 8,
  },
  daySwitcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dayNavGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  dayChevronBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayLabelBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  dayLabelText: {
    color: palette.textPrimary,
    fontSize: 16,
    fontFamily: 'InterBold',
    letterSpacing: -0.2,
  },
  daySummaryRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  todayJumpBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  todayJumpText: {
    fontSize: 12,
    fontFamily: 'InterBold',
  },
  dayTotalText: {
    color: palette.textPrimary,
    fontSize: 16,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  datePickerModal: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 22,
    padding: 16,
  },
  modalButtonContainer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  modalCloseButton: {
    height: 46,
    borderRadius: 14,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseButtonOG: {
    height: 46,
    borderRadius: 14,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseButtonText: {
    textAlign: 'center',
    fontFamily: 'InterBold',
    fontSize: 15,
  },
  modalCancelButtonText: {
    textAlign: 'center',
    fontFamily: 'InterSemiBold',
    fontSize: 15,
  },
  listContainer: {
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionHeaderTitle: {
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  sectionHeaderHint: {
    fontSize: 12,
    fontFamily: 'InterRegular',
  },
  listItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  listItemFirst: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  listItemLast: {
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  itemCategoryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
    paddingRight: 12,
  },
  categoryDot: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryInitial: {
    fontSize: 14,
    fontFamily: 'InterBold',
  },
  itemCategoryText: {
    fontFamily: 'InterSemiBold',
    fontSize: 15.5,
  },
  itemCountBadge: {
    fontSize: 11,
    fontFamily: 'InterBold',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  itemText: {
    fontFamily: 'InterBold',
    fontSize: 15.5,
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    paddingVertical: 44,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: 'InterBold',
    fontSize: 16,
  },
  emptySub: {
    fontFamily: 'InterRegular',
    fontSize: 13.5,
    textAlign: 'center',
  },
}));

export default AnalyticsHome;
