import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  ScrollView,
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
  const [newBudget, setNewBudget] = useState<string>('');

  const currentRemaining = currentBudget - monthExpense;
  const isCurrentlyOver = currentRemaining < 0;

  const projectedRemaining = currentBudget - (monthExpense + upcomingRecurring);
  const isProjectedOver = projectedRemaining < 0;

  const handleSave = () => {
    const budgetValue = parseFloat(newBudget);
    if (isNaN(budgetValue) || budgetValue < 0) {
      Alert.alert('Invalid Input', 'Please enter a valid positive number for the budget.');
      return;
    }
    onSaveBudget(budgetValue);
    setNewBudget('');
  };

  const handleCancel = () => {
    setNewBudget('');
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
          >
            {/* Modal Header */}
            <View style={styles.headerRow}>
              <View style={styles.headerTitleContainer}>
                <Text style={styles.modalTitle}>Monthly Budget</Text>
                <Text style={styles.modalSubtitle}>Overview & recurring breakdown</Text>
              </View>
              <Pressable onPress={handleCancel} hitSlop={8} style={styles.closeIconBtn}>
                <Ionicons name="close" size={22} color="#666" />
              </Pressable>
            </View>

            {/* Budget Breakdown Card */}
            <View style={styles.breakdownCard}>
              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownLabel}>Monthly Budget</Text>
                <Text style={styles.breakdownValue}>₹{currentBudget.toFixed(2)}</Text>
              </View>

              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownLabel}>Logged Expenses</Text>
                <Text style={[styles.breakdownValue, styles.negativeText]}>
                  -₹{monthExpense.toFixed(2)}
                </Text>
              </View>

              <View style={[styles.breakdownRow, styles.dividerRow]}>
                <Text style={styles.breakdownLabelSub}>Current Remaining</Text>
                <Text
                  style={[
                    styles.breakdownValue,
                    isCurrentlyOver ? styles.overText : styles.underText,
                  ]}
                >
                  ₹{Math.abs(currentRemaining).toFixed(2)} {isCurrentlyOver ? 'Over' : 'Left'}
                </Text>
              </View>

              {upcomingRecurring > 0 && (
                <>
                  <View style={styles.breakdownRow}>
                    <View style={styles.recurringLabelRow}>
                      <MaterialIcons name="autorenew" size={15} color="#0ac7b8" />
                      <Text style={styles.breakdownLabel}>Upcoming Recurring</Text>
                    </View>
                    <Text style={[styles.breakdownValue, styles.recurringValueText]}>
                      -₹{upcomingRecurring.toFixed(2)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.projectedBox,
                      isProjectedOver ? styles.projectedBoxOver : styles.projectedBoxUnder,
                    ]}
                  >
                    <View style={styles.projectedHeaderRow}>
                      <Text
                        style={[
                          styles.projectedLabel,
                          isProjectedOver ? styles.projectedLabelOver : styles.projectedLabelUnder,
                        ]}
                      >
                        Effective After Recurring
                      </Text>
                      <Text
                        style={[
                          styles.projectedAmount,
                          isProjectedOver ? styles.overText : styles.underText,
                        ]}
                      >
                        ₹{Math.abs(projectedRemaining).toFixed(2)}{' '}
                        {isProjectedOver ? 'Over' : 'Left'}
                      </Text>
                    </View>
                    <Text style={styles.projectedNote}>
                      {isProjectedOver
                        ? 'Upcoming recurring bills will exceed your monthly budget.'
                        : 'Estimated balance after scheduled recurring bills for this month.'}
                    </Text>
                  </View>
                </>
              )}
            </View>

            {/* Upcoming Recurring Items List */}
            {upcomingItems && upcomingItems.length > 0 && (
              <View style={styles.upcomingSection}>
                <Text style={styles.sectionHeader}>Upcoming Bills This Month</Text>
                {upcomingItems.map((item, index) => {
                  const catName = getCategoryName(item.category_id);
                  return (
                    <View key={`${item.id}-${index}`} style={styles.upcomingItemRow}>
                      <View style={styles.upcomingItemLeft}>
                        <Text style={styles.upcomingItemTitle}>
                          {item.description || catName || 'Recurring Bill'}
                        </Text>
                        <Text style={styles.upcomingItemDate}>
                          Due {formatDueDate(item.dueDate)}
                          {catName && item.description ? ` • ${catName}` : ''}
                        </Text>
                      </View>
                      <Text style={styles.upcomingItemAmount}>
                        ₹{item.amount.toFixed(2)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Update Budget Section */}
            <View style={styles.updateSection}>
              <Text style={styles.sectionHeader}>Update Budget</Text>
              <TextInput
                style={styles.budgetInput}
                keyboardType="numeric"
                placeholder={currentBudget > 0 ? `Current: ₹${currentBudget.toFixed(0)}` : 'Enter budget amount'}
                placeholderTextColor="#999"
                value={newBudget}
                onChangeText={setNewBudget}
                maxLength={10}
              />

              <View style={styles.modalButtonContainer}>
                <Pressable onPress={handleSave} style={[styles.modalButton, styles.saveButton]}>
                  <Text style={styles.modalButtonText}>Save Budget</Text>
                </Pressable>
                <Pressable onPress={handleCancel} style={[styles.modalButton, styles.cancelButton]}>
                  <Text style={styles.modalButtonText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export default BudgetInputModal;

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  modalContainer: {
    width: '88%',
    maxHeight: '85%',
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 8,
  },
  scrollContent: {
    paddingBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  headerTitleContainer: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#171223',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  closeIconBtn: {
    padding: 4,
  },
  breakdownCard: {
    backgroundColor: '#F8F9FB',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ECEEF2',
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  dividerRow: {
    borderTopWidth: 1,
    borderTopColor: '#E5E8EC',
    marginTop: 6,
    paddingTop: 8,
  },
  breakdownLabel: {
    fontSize: 14,
    color: '#555',
  },
  breakdownLabelSub: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  breakdownValue: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#171223',
  },
  negativeText: {
    color: '#D9534F',
  },
  underText: {
    color: '#0aa194',
  },
  overText: {
    color: '#E63946',
  },
  recurringLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  recurringValueText: {
    color: '#0aa194',
  },
  projectedBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  projectedBoxUnder: {
    backgroundColor: 'rgba(10, 199, 184, 0.08)',
    borderColor: 'rgba(10, 199, 184, 0.25)',
  },
  projectedBoxOver: {
    backgroundColor: 'rgba(230, 57, 70, 0.08)',
    borderColor: 'rgba(230, 57, 70, 0.25)',
  },
  projectedHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  projectedLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  projectedLabelUnder: {
    color: '#087c71',
  },
  projectedLabelOver: {
    color: '#C92A2A',
  },
  projectedAmount: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  projectedNote: {
    fontSize: 11,
    color: '#777',
    marginTop: 4,
  },
  upcomingSection: {
    marginBottom: 16,
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: '#333',
    marginBottom: 8,
  },
  upcomingItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FAFAFC',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#EFEFEF',
  },
  upcomingItemLeft: {
    flex: 1,
    marginRight: 10,
  },
  upcomingItemTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#222',
  },
  upcomingItemDate: {
    fontSize: 11,
    color: '#777',
    marginTop: 2,
  },
  upcomingItemAmount: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#171223',
  },
  updateSection: {
    marginTop: 4,
  },
  budgetInput: {
    width: '100%',
    height: 48,
    borderColor: '#D8DCE3',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
    textAlign: 'center',
    color: '#171223',
    backgroundColor: '#FAFAFA',
    marginBottom: 14,
  },
  modalButtonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButton: {
    backgroundColor: '#0ac7b8',
  },
  cancelButton: {
    backgroundColor: '#A0A0A0',
  },
  modalButtonText: {
    color: 'white',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
