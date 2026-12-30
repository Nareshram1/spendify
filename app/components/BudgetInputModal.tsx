import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { UpcomingRecurringItem } from '@/utils/recurringExpenseTypes';

export interface BudgetModalProps {
  isVisible: boolean;
  onClose: () => void;
  currentBudget: number;
  onSaveBudget: (newBudget: number) => void;
  monthExpense?: number;
  upcomingRecurring?: number;
  upcomingItems?: UpcomingRecurringItem[];
  categories?: { id: string | number; name: string }[];
}

const formatCurrency = (val: number) =>
  `₹${Math.abs(val).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const BudgetInputModal: React.FC<BudgetModalProps> = ({
  isVisible,
  onClose,
  currentBudget,
  onSaveBudget,
  monthExpense = 0,
  upcomingRecurring = 0,
  upcomingItems = [],
  categories = [],
}) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const [newBudget, setNewBudget] = useState<string>('');
  const [billsExpanded, setBillsExpanded] = useState<boolean>(false);

  useEffect(() => {
    if (isVisible) {
      setNewBudget(currentBudget > 0 ? String(Math.round(currentBudget)) : '');
      setBillsExpanded(false);
    }
  }, [isVisible, currentBudget]);

  const parsedInput = parseFloat(newBudget);
  const previewBudget = !isNaN(parsedInput) && parsedInput >= 0 ? parsedInput : currentBudget;

  const currentRemaining = previewBudget - monthExpense;
  const isCurrentlyOver = currentRemaining < 0;

  const projectedRemaining = previewBudget - (monthExpense + upcomingRecurring);
  const isProjectedOver = projectedRemaining < 0;

  const spentPct = previewBudget > 0 ? Math.min((monthExpense / previewBudget) * 100, 100) : 0;
  const totalCommittedPct =
    previewBudget > 0
      ? Math.min(((monthExpense + upcomingRecurring) / previewBudget) * 100, 100)
      : 0;
  const upcomingPct = Math.max(0, totalCommittedPct - spentPct);

  const handleQuickAdjust = (delta: number) => {
    const base = !isNaN(parsedInput) && parsedInput >= 0 ? parsedInput : currentBudget;
    const next = Math.max(0, Math.round(base + delta));
    setNewBudget(String(next));
  };

  const handleSave = () => {
    const budgetValue = parseFloat(newBudget);
    if (isNaN(budgetValue) || budgetValue < 0) {
      Alert.alert('Invalid Input', 'Please enter a valid positive number for the budget.');
      return;
    }
    onSaveBudget(budgetValue);
  };

  const handleCancel = () => {
    onClose();
  };

  const getCategoryName = (categoryId: string) => {
    const found = categories.find((c) => String(c.id) === String(categoryId));
    return found ? found.name : '';
  };

  const formatDueDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    } catch {
      return dateStr;
    }
  };

  return (
    <Modal
      visible={isVisible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Modal Header */}
            <View style={styles.headerRow}>
              <View style={styles.headerTitleContainer}>
                <Text style={styles.modalTitle}>Monthly Budget</Text>
                <Text style={styles.modalSubtitle}>Track limit, spend & upcoming bills</Text>
              </View>
              <Pressable onPress={handleCancel} hitSlop={8} style={styles.closeIconBtn}>
                <Ionicons name="close" size={20} color="#C8C3DE" />
              </Pressable>
            </View>

            {/* Hero Status Card */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View>
                  <Text style={styles.heroLabel}>
                    {isCurrentlyOver ? 'OVER BUDGET' : 'REMAINING THIS MONTH'}
                  </Text>
                  <Text
                    style={[
                      styles.heroAmount,
                      isCurrentlyOver ? styles.overText : styles.underText,
                    ]}
                  >
                    {formatCurrency(currentRemaining)}{' '}
                    <Text style={styles.heroAmountUnit}>{isCurrentlyOver ? 'over' : 'left'}</Text>
                  </Text>
                </View>
                {previewBudget > 0 && (
                  <View style={styles.pctBadge}>
                    <Text style={styles.pctBadgeText}>{Math.round(spentPct)}% used</Text>
                  </View>
                )}
              </View>

              {/* Visual Stacked Progress Bar */}
              {previewBudget > 0 && (
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barSpent,
                      {
                        width: `${spentPct}%`,
                        backgroundColor: isCurrentlyOver ? stylePalette.danger : stylePalette.primary,
                      },
                    ]}
                  />
                  {upcomingPct > 0 && (
                    <View
                      style={[
                        styles.barUpcoming,
                        {
                          width: `${upcomingPct}%`,
                          backgroundColor: isProjectedOver ? '#FF9F43' : '#7B6CF6',
                        },
                      ]}
                    />
                  )}
                </View>
              )}

              {/* 3 Compact Stat Pills */}
              <View style={styles.statsRow}>
                <View style={styles.statPill}>
                  <Text style={styles.statLabel}>BUDGET</Text>
                  <Text style={styles.statVal}>{formatCurrency(previewBudget)}</Text>
                </View>
                <View style={styles.statPill}>
                  <Text style={styles.statLabel}>SPENT</Text>
                  <Text style={[styles.statVal, styles.negativeText]}>
                    {formatCurrency(monthExpense)}
                  </Text>
                </View>
                <View style={styles.statPill}>
                  <Text style={styles.statLabel}>AFTER BILLS</Text>
                  <Text
                    style={[
                      styles.statVal,
                      isProjectedOver ? styles.overText : styles.underText,
                    ]}
                  >
                    {isProjectedOver ? '-' : ''}
                    {formatCurrency(projectedRemaining)}
                  </Text>
                </View>
              </View>

              {upcomingRecurring > 0 && (
                <View style={styles.recurringHintRow}>
                  <MaterialIcons
                    name="autorenew"
                    size={14}
                    color={isProjectedOver ? '#FF9F43' : '#A79BFF'}
                  />
                  <Text style={styles.recurringHintText}>
                    Includes {formatCurrency(upcomingRecurring)} in upcoming recurring bills
                  </Text>
                </View>
              )}
            </View>

            {/* Quick Edit Budget Section */}
            <View style={styles.updateSection}>
              <Text style={styles.sectionHeader}>Set Monthly Limit</Text>
              <View style={styles.inputRow}>
                <Text style={styles.currencyPrefix}>₹</Text>
                <TextInput
                  style={styles.budgetInput}
                  keyboardType="numeric"
                  placeholder="Enter amount"
                  placeholderTextColor="#7E7899"
                  value={newBudget}
                  onChangeText={setNewBudget}
                  maxLength={10}
                />
                {newBudget.length > 0 && (
                  <TouchableOpacity onPress={() => setNewBudget('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={18} color="#7E7899" />
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.quickChipsRow}>
                {[-1000, 1000, 2000, 5000].map((delta) => (
                  <TouchableOpacity
                    key={delta}
                    style={styles.quickChip}
                    onPress={() => handleQuickAdjust(delta)}
                  >
                    <Text style={styles.quickChipText}>
                      {delta > 0 ? `+₹${delta / 1000}k` : `-₹${Math.abs(delta) / 1000}k`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.modalButtonContainer}>
                <Pressable onPress={handleCancel} style={[styles.modalButton, styles.cancelButton]}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
                <Pressable onPress={handleSave} style={[styles.modalButton, styles.saveButton]}>
                  <Text style={styles.saveButtonText}>Save Budget</Text>
                </Pressable>
              </View>
            </View>

            {/* Collapsible Upcoming Bills */}
            {upcomingItems && upcomingItems.length > 0 && (
              <View style={styles.upcomingSection}>
                <TouchableOpacity
                  style={styles.upcomingHeaderBtn}
                  onPress={() => setBillsExpanded((prev) => !prev)}
                  activeOpacity={0.75}
                >
                  <View style={styles.upcomingHeaderLeft}>
                    <MaterialIcons name="autorenew" size={16} color={stylePalette.textPrimary} />
                    <Text style={styles.upcomingHeaderTitle}>
                      Upcoming Bills ({upcomingItems.length}) · {formatCurrency(upcomingRecurring)}
                    </Text>
                  </View>
                  <Ionicons
                    name={billsExpanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={stylePalette.textSecondary}
                  />
                </TouchableOpacity>

                {billsExpanded && (
                  <View style={styles.upcomingList}>
                    {upcomingItems.map((item, index) => {
                      const catName = getCategoryName(item.category_id);
                      return (
                        <View key={`${item.id}-${index}`} style={styles.upcomingItemRow}>
                          <View style={styles.upcomingItemLeft}>
                            <Text style={styles.upcomingItemTitle} numberOfLines={1}>
                              {item.description || catName || 'Recurring Bill'}
                            </Text>
                            <Text style={styles.upcomingItemDate}>
                              Due {formatDueDate(item.dueDate)}
                              {catName && item.description ? ` · ${catName}` : ''}
                            </Text>
                          </View>
                          <Text style={styles.upcomingItemAmount}>
                            ₹{item.amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export default BudgetInputModal;

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(8, 6, 15, 0.78)',
  },
  modalContainer: {
    width: '90%',
    maxHeight: '88%',
    backgroundColor: palette.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: palette.separator,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 10,
  },
  scrollContent: {
    paddingBottom: 4,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitleContainer: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
  },
  modalSubtitle: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  closeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: palette.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCard: {
    backgroundColor: palette.surface,
    borderRadius: 16,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: '#342D4E',
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroLabel: {
    color: palette.textSecondary,
    fontSize: 10,
    fontFamily: 'InterSemiBold',
    letterSpacing: 0.8,
  },
  heroAmount: {
    fontSize: 26,
    fontFamily: 'InterBold',
    marginTop: 2,
  },
  heroAmountUnit: {
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  pctBadge: {
    backgroundColor: palette.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  pctBadgeText: {
    color: palette.textSecondary,
    fontSize: 11,
    fontFamily: 'InterSemiBold',
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.bg,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  barSpent: {
    height: '100%',
  },
  barUpcoming: {
    height: '100%',
    opacity: 0.85,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statPill: {
    flex: 1,
    backgroundColor: palette.surfaceElevated,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  statLabel: {
    color: palette.textMuted,
    fontSize: 9,
    fontFamily: 'InterSemiBold',
    letterSpacing: 0.6,
  },
  statVal: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: 'InterBold',
    marginTop: 3,
  },
  negativeText: {
    color: '#FF8A8A',
  },
  overText: {
    color: '#FF6B6B',
  },
  underText: {
    color: palette.textPrimary,
  },
  recurringHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recurringHintText: {
    color: palette.textSecondary,
    fontSize: 11,
    flex: 1,
  },
  updateSection: {
    gap: 10,
  },
  sectionHeader: {
    fontSize: 13,
    fontFamily: 'InterBold',
    color: palette.textSecondary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.separator,
    paddingHorizontal: 14,
    height: 48,
  },
  currencyPrefix: {
    color: palette.textPrimary,
    fontSize: 18,
    fontFamily: 'InterBold',
    marginRight: 8,
  },
  budgetInput: {
    flex: 1,
    color: palette.textPrimary,
    fontSize: 17,
    fontFamily: 'InterBold',
  },
  quickChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickChip: {
    flex: 1,
    backgroundColor: palette.surface,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  quickChipText: {
    color: palette.textPrimary,
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  modalButtonContainer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveButton: {
    backgroundColor: palette.primary,
  },
  cancelButton: {
    backgroundColor: palette.surface,
  },
  saveButtonText: {
    color: palette.onPrimary,
    fontSize: 15,
    fontFamily: 'InterBold',
  },
  cancelButtonText: {
    color: palette.textSecondary,
    fontSize: 15,
    fontFamily: 'InterSemiBold',
  },
  upcomingSection: {
    backgroundColor: palette.surface,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#342D4E',
  },
  upcomingHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  upcomingHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  upcomingHeaderTitle: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  upcomingList: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 6,
  },
  upcomingItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: palette.surfaceElevated,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  upcomingItemLeft: {
    flex: 1,
    marginRight: 10,
  },
  upcomingItemTitle: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  upcomingItemDate: {
    color: palette.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  upcomingItemAmount: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: 'InterBold',
  },
}));
