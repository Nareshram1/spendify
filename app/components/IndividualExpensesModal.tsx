import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
  Pressable,
} from 'react-native';
import { ExpenseService, type Expense } from '@/utils/database';
import ExpenseActionModal from './ExpenseActionModal';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';

interface IndividualExpensesModalProps {
  visible: boolean;
  category: string;
  individualExpenses: Expense[];
  onClose: () => void;
  onRefresh: () => void;
  userID: string;
}

const IndividualExpensesModal: React.FC<IndividualExpensesModalProps> = ({
  visible,
  category,
  individualExpenses,
  onClose,
  onRefresh,
  userID,
}) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const { palette } = useAppTheme();
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [isActionModalVisible, setIsActionModalVisible] = useState(false);
  const [currentIndividualExpenses, setCurrentIndividualExpenses] =
    useState<Expense[]>(individualExpenses);

  useEffect(() => {
    setCurrentIndividualExpenses(individualExpenses);
  }, [individualExpenses]);

  const totalAmount = useMemo(
    () => currentIndividualExpenses.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0),
    [currentIndividualExpenses]
  );

  const handleEdit = (expense: Expense) => {
    setSelectedExpense(expense);
    setIsActionModalVisible(true);
  };

  const handleDelete = async () => {
    if (!selectedExpense) return;
    Alert.alert(
      'Delete Expense',
      `Delete ₹${selectedExpense.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const success = await ExpenseService.deleteExpense(selectedExpense.id);
            if (success) {
              setCurrentIndividualExpenses((prev) =>
                prev.filter((exp) => exp.id !== selectedExpense.id)
              );
              setIsActionModalVisible(false);
              setSelectedExpense(null);
              onRefresh();
            } else {
              Alert.alert('Error', 'Failed to delete expense. Please try again.');
            }
          },
        },
      ],
      { cancelable: true }
    );
  };

  const handleUpdate = async (updatedExpense: Expense) => {
    const success = await ExpenseService.updateExpense(updatedExpense.id, {
      amount: updatedExpense.amount,
      category_id: updatedExpense.category_id,
      expense_method: updatedExpense.expense_method,
      expense_date:
        typeof updatedExpense.expense_date === 'string'
          ? updatedExpense.expense_date
          : new Date(updatedExpense.expense_date).toISOString(),
      description: updatedExpense.description,
    });
    if (success) {
      setCurrentIndividualExpenses((prev) =>
        prev.map((exp) => (exp.id === updatedExpense.id ? updatedExpense : exp))
      );
      setIsActionModalVisible(false);
      setSelectedExpense(null);
      onRefresh();
    } else {
      Alert.alert('Error', 'Failed to update expense. Please try again.');
    }
  };

  const handleCloseActionModal = () => {
    setIsActionModalVisible(false);
    setSelectedExpense(null);
  };

  return (
    <>
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: palette.surfaceOverlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: palette.bg }]}>
          <View style={[styles.handle, { backgroundColor: palette.textMuted }]} />

          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={[styles.title, { color: palette.textPrimary }]} numberOfLines={1}>
                {category}
              </Text>
              <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
                {currentIndividualExpenses.length}{' '}
                {currentIndividualExpenses.length === 1 ? 'entry' : 'entries'} · ₹
                {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: palette.surfaceElevated }]}
              hitSlop={8}
            >
              <Ionicons name="close" size={18} color={palette.textSecondary} />
            </TouchableOpacity>
          </View>

          {currentIndividualExpenses.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
                No expenses left
              </Text>
              <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                Everything in this category has been removed.
              </Text>
            </View>
          ) : (
            <FlatList
              data={currentIndividualExpenses}
              keyExtractor={(item) => String(item.id)}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
              renderItem={({ item, index }) => {
                const isFirst = index === 0;
                const isLast = index === currentIndividualExpenses.length - 1;
                return (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => handleEdit(item)}
                    style={[
                      styles.row,
                      { backgroundColor: palette.surface },
                      isFirst && styles.rowFirst,
                      isLast && styles.rowLast,
                      !isLast && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: palette.separator,
                      },
                    ]}
                  >
                    <View style={styles.rowLeft}>
                      <Text
                        style={[styles.rowTitle, { color: palette.textPrimary }]}
                        numberOfLines={1}
                      >
                        {item.description?.trim() ? item.description.trim() : category}
                      </Text>
                      <Text style={[styles.rowMeta, { color: palette.textSecondary }]}>
                        {(item.expense_method || 'UPI').toUpperCase()} ·{' '}
                        {new Date(item.expense_date).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </Text>
                    </View>
                    <View style={styles.rowRight}>
                      <Text style={[styles.rowAmount, { color: palette.textPrimary }]}>
                        ₹{Number(item.amount).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      </View>

    </Modal>
    <ExpenseActionModal
        visible={isActionModalVisible}
        expense={selectedExpense}
        onClose={handleCloseActionModal}
        onDelete={handleDelete}
        onUpdate={handleUpdate}
        userID={userID}
    />
    </>
  );
};

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '78%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    opacity: 0.4,
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  headerLeft: {
    flex: 1,
    paddingRight: 12,
  },
  title: {
    fontSize: 22,
    fontFamily: 'InterBold',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: 'InterRegular',
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  rowFirst: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  rowLast: {
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  rowLeft: {
    flex: 1,
    paddingRight: 12,
  },
  rowTitle: {
    fontSize: 15,
    fontFamily: 'InterSemiBold',
  },
  rowMeta: {
    fontSize: 12,
    fontFamily: 'InterRegular',
    marginTop: 2,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowAmount: {
    fontSize: 15,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
  },
  emptyState: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: 'InterSemiBold',
  },
  emptySub: {
    fontSize: 14,
    fontFamily: 'InterRegular',
  },
}));

export default IndividualExpensesModal;
