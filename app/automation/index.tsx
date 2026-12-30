import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { getValueFor } from '../../utils/secureStore';
import { RecurringExpense } from '../../utils/recurringExpenseTypes';
import {
  getRecurringExpenses,
  saveRecurringExpense,
  deleteRecurringExpense,
  toggleRecurringExpenseStatus,
} from '../../utils/recurringExpenseDB';
import {
  getRecurrenceDescription,
  getNextDueDateString,
} from '../../utils/recurringExpenseProcessor';
import RecurringExpenseModal from '../components/RecurringExpenseModal';
import { getCategoriesForUser } from '../../utils/database';
import { AnimatedEntrance, AnimatedPressable } from '../components/AnimatedPrimitives';

type Category = {
  id: string;
  name: string;
  user_id: string;
};

export default function AutomationScreen() {
  const { palette } = useStyleTheme();
  const styles = getStyles(palette);

  const [userID, setUserID] = useState<string>('');
  const [recurringExpenses, setRecurringExpenses] = useState<RecurringExpense[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<RecurringExpense | null>(null);

  useEffect(() => {
    const fetchUser = async () => {
      const storedUserId = await getValueFor('user_id');
      if (storedUserId) {
        setUserID(storedUserId);
        await loadData(storedUserId);
      } else {
        router.replace('/login');
      }
    };
    fetchUser();
  }, []);

  const loadData = async (userId: string) => {
    try {
      setLoading(true);
      const [cats, expenses] = await Promise.all([
        getCategoriesForUser(userId),
        getRecurringExpenses(userId),
      ]);
      setCategories(cats);
      setRecurringExpenses(expenses);
    } catch (error) {
      console.error('Error loading data:', error);
      Alert.alert('Error', 'Failed to load recurring expenses.');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = useCallback(async () => {
    if (!userID) return;
    setRefreshing(true);
    try {
      const [cats, expenses] = await Promise.all([
        getCategoriesForUser(userID),
        getRecurringExpenses(userID),
      ]);
      setCategories(cats);
      setRecurringExpenses(expenses);
    } catch (error) {
      console.error('Error refreshing:', error);
    } finally {
      setRefreshing(false);
    }
  }, [userID]);

  const handleAddNew = () => {
    setSelectedExpense(null);
    setModalVisible(true);
  };

  const handleEdit = (expense: RecurringExpense) => {
    setSelectedExpense(expense);
    setModalVisible(true);
  };

  const handleSave = async (expenseData: Partial<RecurringExpense>) => {
    try {
      await saveRecurringExpense(userID, expenseData);
      const expenses = await getRecurringExpenses(userID);
      setRecurringExpenses(expenses);
    } catch (error) {
      console.error('Error saving recurring expense:', error);
      Alert.alert('Error', 'Failed to save recurring expense.');
    }
  };

  const handleDelete = async (expenseId: string) => {
    try {
      await deleteRecurringExpense(userID, expenseId);
      setRecurringExpenses((prev) => prev.filter((item) => item.id !== expenseId));
    } catch (error) {
      console.error('Error deleting recurring expense:', error);
      Alert.alert('Error', 'Failed to delete recurring expense.');
    }
  };

  const handleToggleStatus = async (expense: RecurringExpense) => {
    try {
      await toggleRecurringExpenseStatus(userID, expense.id);
      setRecurringExpenses((prev) =>
        prev.map((item) =>
          item.id === expense.id ? { ...item, is_active: !item.is_active } : item
        )
      );
    } catch (error) {
      console.error('Error toggling status:', error);
      Alert.alert('Error', 'Failed to update status.');
    }
  };

  const getCategoryName = (categoryId: string): string => {
    const category = categories.find((c) => String(c.id) === String(categoryId));
    return category ? category.name : 'Unknown';
  };

  const summary = useMemo(() => {
    const active = recurringExpenses.filter((e) => e.is_active);
    const activeTotal = active.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    return {
      activeCount: active.length,
      pausedCount: recurringExpenses.length - active.length,
      activeTotal,
    };
  }, [recurringExpenses]);

  const renderExpenseItem = ({ item, index }: { item: RecurringExpense; index: number }) => {
    const categoryName = getCategoryName(item.category_id);
    const recurrenceDesc = getRecurrenceDescription(item);
    const nextDueDate = getNextDueDateString(item);
    const isOverdue = nextDueDate === 'Overdue';

    return (
      <AnimatedEntrance index={index} delayMs={40} offsetY={10}>
        <TouchableOpacity
          style={[
            styles.expenseCard,
            !item.is_active && styles.inactiveCard,
          ]}
          onPress={() => handleEdit(item)}
          activeOpacity={0.78}
        >
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderLeft}>
              <View
                style={[
                  styles.iconBadge,
                  {
                    backgroundColor: item.is_active ? palette.accentSoft : palette.surfaceElevated,
                  },
                ]}
              >
                <Ionicons
                  name="repeat"
                  size={18}
                  color={item.is_active ? palette.accent : palette.textMuted}
                />
              </View>
              <View style={styles.titleBlock}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {item.description || categoryName}
                </Text>
                <Text style={styles.cardSubtitle} numberOfLines={1}>
                  {categoryName} · {recurrenceDesc}
                </Text>
              </View>
            </View>
            <View style={styles.cardHeaderRight}>
              <Text style={styles.expenseAmount}>
                ₹{item.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </Text>
            </View>
          </View>

          <View style={[styles.cardFooter, { borderTopColor: palette.separator }]}>
            <View style={styles.badgesRow}>
              {!item.is_active ? (
                <View style={[styles.statusPill, { backgroundColor: palette.warningSoft }]}>
                  <Text style={[styles.statusPillText, { color: palette.warning }]}>Paused</Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: isOverdue ? palette.dangerSoft : palette.positiveSoft },
                  ]}
                >
                  <Ionicons
                    name={isOverdue ? 'alert-circle-outline' : 'calendar-outline'}
                    size={12}
                    color={isOverdue ? palette.danger : palette.positive}
                  />
                  <Text
                    style={[
                      styles.statusPillText,
                      { color: isOverdue ? palette.danger : palette.positive },
                    ]}
                  >
                    Next: {nextDueDate}
                  </Text>
                </View>
              )}

              {item.occurrences_created > 0 && (
                <View style={[styles.statusPill, { backgroundColor: palette.surfaceElevated }]}>
                  <Text style={[styles.statusPillText, { color: palette.textSecondary }]}>
                    {item.occurrences_created}× logged
                  </Text>
                </View>
              )}
            </View>

            <TouchableOpacity
              onPress={() => handleToggleStatus(item)}
              style={[
                styles.toggleChip,
                {
                  backgroundColor: item.is_active ? palette.surfaceElevated : palette.positiveSoft,
                },
              ]}
              hitSlop={6}
            >
              <Ionicons
                name={item.is_active ? 'pause' : 'play'}
                size={14}
                color={item.is_active ? palette.textSecondary : palette.positive}
              />
              <Text
                style={[
                  styles.toggleChipText,
                  { color: item.is_active ? palette.textSecondary : palette.positive },
                ]}
              >
                {item.is_active ? 'Pause' : 'Resume'}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </AnimatedEntrance>
    );
  };

  const renderEmptyState = () => (
    <AnimatedEntrance index={1} style={styles.emptyState}>
      <View style={[styles.emptyIconCircle, { backgroundColor: palette.accentSoft }]}>
        <Ionicons name="repeat-outline" size={38} color={palette.accent} />
      </View>
      <Text style={styles.emptyStateTitle}>No Recurring Rules</Text>
      <Text style={styles.emptyStateText}>
        Automate regular bills, rent, and subscriptions so they log themselves on schedule.
      </Text>
      <AnimatedPressable style={styles.emptyStateButton} onPress={handleAddNew}>
        <Ionicons name="add-circle-outline" size={20} color={palette.onAccent} />
        <Text style={styles.emptyStateButtonText}>Create Your First Rule</Text>
      </AnimatedPressable>
    </AnimatedEntrance>
  );

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerIconBtn} hitSlop={8}>
          <Ionicons name="arrow-back" size={20} color={palette.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Automation</Text>
        <AnimatedPressable onPress={handleAddNew} style={styles.addBtn} hitSlop={8}>
          <Ionicons name="add" size={22} color={palette.onAccent} />
        </AnimatedPressable>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={palette.accent} />
          <Text style={styles.loadingText}>Loading rules...</Text>
        </View>
      ) : (
        <FlatList
          data={recurringExpenses}
          renderItem={renderExpenseItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <>
              {/* Summary Hero Card */}
              {recurringExpenses.length > 0 && (
                <AnimatedEntrance index={0} style={styles.summaryCard}>
                  <View style={styles.summaryCol}>
                    <Text style={styles.summaryLabel}>Active rules</Text>
                    <Text style={styles.summaryValue}>{summary.activeCount}</Text>
                    {summary.pausedCount > 0 && (
                      <Text style={styles.summaryMeta}>{summary.pausedCount} paused</Text>
                    )}
                  </View>
                  <View style={[styles.summaryDivider, { backgroundColor: palette.separator }]} />
                  <View style={[styles.summaryCol, { alignItems: 'flex-end' }]}>
                    <Text style={styles.summaryLabel}>Scheduled total</Text>
                    <Text style={[styles.summaryValue, { color: palette.accent }]}>
                      ₹{summary.activeTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </Text>
                    <Text style={styles.summaryMeta}>across active rules</Text>
                  </View>
                </AnimatedEntrance>
              )}

              {/* Subtle Info Banner */}
              <View style={styles.infoBanner}>
                <Ionicons name="sparkles-outline" size={16} color={palette.accent} />
                <Text style={styles.infoBannerText}>
                  Due expenses are logged automatically when you open Spendify.
                </Text>
              </View>
            </>
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={palette.accent}
              colors={[palette.accent]}
              progressBackgroundColor={palette.surface}
            />
          }
          ListEmptyComponent={renderEmptyState}
        />
      )}

      <RecurringExpenseModal
        visible={modalVisible}
        recurringExpense={selectedExpense}
        onClose={() => {
          setModalVisible(false);
          setSelectedExpense(null);
        }}
        onSave={handleSave}
        onDelete={handleDelete}
        userID={userID}
      />
    </SafeAreaView>
  );
}

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.separator,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.separator,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 19,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
    letterSpacing: -0.3,
  },
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    color: palette.textSecondary,
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  listContent: {
    padding: 18,
    paddingBottom: 32,
    flexGrow: 1,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: palette.separator,
    marginBottom: 12,
  },
  summaryCol: {
    flex: 1,
  },
  summaryDivider: {
    width: 1,
    height: 44,
    marginHorizontal: 16,
  },
  summaryLabel: {
    fontSize: 12,
    fontFamily: 'InterSemiBold',
    color: palette.textSecondary,
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 24,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  summaryMeta: {
    fontSize: 11.5,
    fontFamily: 'InterRegular',
    color: palette.textMuted,
    marginTop: 2,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.accentSoft,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    marginBottom: 14,
    gap: 9,
  },
  infoBannerText: {
    color: palette.textPrimary,
    fontSize: 12.5,
    fontFamily: 'InterSemiBold',
    flex: 1,
    lineHeight: 18,
  },
  expenseCard: {
    backgroundColor: palette.surface,
    borderRadius: 18,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  inactiveCard: {
    opacity: 0.72,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15.5,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
  },
  cardSubtitle: {
    fontSize: 12.5,
    fontFamily: 'InterRegular',
    color: palette.textSecondary,
    marginTop: 2,
  },
  cardHeaderRight: {
    alignItems: 'flex-end',
  },
  expenseAmount: {
    fontSize: 17,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 11.5,
    fontFamily: 'InterSemiBold',
  },
  toggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  toggleChipText: {
    fontSize: 12,
    fontFamily: 'InterBold',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  emptyIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
    marginBottom: 8,
  },
  emptyStateText: {
    fontSize: 14,
    fontFamily: 'InterRegular',
    color: palette.textSecondary,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 21,
  },
  emptyStateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.accent,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 999,
    gap: 8,
  },
  emptyStateButtonText: {
    color: palette.onAccent,
    fontSize: 15,
    fontFamily: 'InterBold',
  },
}));
