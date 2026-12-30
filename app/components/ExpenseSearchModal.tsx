import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fetchUserExpenses, ExpenseService } from '@/utils/database';
import { expenseDateKey } from '@/utils/expenseDates';
import ExpenseActionModal from './ExpenseActionModal';
import { useAppTheme } from '@/hooks/useAppTheme';

interface ExpenseSearchModalProps {
  visible: boolean;
  userID: string;
  onClose: () => void;
  onChanged?: () => void;
}

const ExpenseSearchModal: React.FC<ExpenseSearchModalProps> = ({
  visible,
  userID,
  onClose,
  onChanged,
}) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const { palette } = useAppTheme();
  const [query, setQuery] = useState('');
  const [allExpenses, setAllExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<any | null>(null);
  const [editorVisible, setEditorVisible] = useState(false);

  const loadExpenses = useCallback(async () => {
    if (!userID) return;
    setLoading(true);
    try {
      const end = expenseDateKey();
      const startDate = new Date();
      startDate.setUTCFullYear(startDate.getUTCFullYear() - 1);
      const start = expenseDateKey(startDate);
      const rows = (await fetchUserExpenses(userID, start, end)) || [];
      const sorted = [...rows].sort((a: any, b: any) =>
        String(b.expense_date || '').localeCompare(String(a.expense_date || ''))
      );
      setAllExpenses(sorted);
    } catch (err) {
      console.error('Search load error:', err);
    } finally {
      setLoading(false);
    }
  }, [userID]);

  useEffect(() => {
    if (visible) {
      setQuery('');
      loadExpenses();
    }
  }, [visible, loadExpenses]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allExpenses.slice(0, 40);
    return allExpenses.filter((item) => {
      const cat = String(item.category?.name || item.category || '').toLowerCase();
      const desc = String(item.description || '').toLowerCase();
      const method = String(item.expense_method || '').toLowerCase();
      const amt = String(item.amount || '');
      return cat.includes(q) || desc.includes(q) || method.includes(q) || amt.includes(q);
    });
  }, [allExpenses, query]);

  const totalMatched = useMemo(
    () => filtered.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0),
    [filtered]
  );

  const handleOpenEdit = (item: any) => {
    setSelectedExpense({
      ...item,
      category: item.category?.name || item.category || 'Unknown',
    });
    setEditorVisible(true);
  };

  const handleUpdate = async (updated: any) => {
    const ok = await ExpenseService.updateExpense(updated.id, {
      amount: updated.amount,
      category_id: updated.category_id,
      expense_method: updated.expense_method,
      expense_date:
        updated.expense_date instanceof Date
          ? updated.expense_date.toISOString()
          : updated.expense_date,
      description: updated.description,
    });
    if (ok) {
      setEditorVisible(false);
      setSelectedExpense(null);
      await loadExpenses();
      onChanged?.();
    } else {
      Alert.alert('Error', 'Could not update expense.');
    }
  };

  const handleDelete = () => {
    if (!selectedExpense) return;
    Alert.alert(
      'Delete Expense',
      `Delete ₹${Number(selectedExpense.amount).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const ok = await ExpenseService.deleteExpense(selectedExpense.id);
            if (ok) {
              setEditorVisible(false);
              setSelectedExpense(null);
              await loadExpenses();
              onChanged?.();
            } else {
              Alert.alert('Error', 'Could not delete expense.');
            }
          },
        },
      ]
    );
  };

  return (
    <>
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: palette.bg }]}>
        {/* Top Search Bar */}
        <View style={styles.topRow}>
          <View style={[styles.searchBox, { backgroundColor: palette.surface }]}>
            <Ionicons name="search" size={18} color={palette.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: palette.textPrimary }]}
              placeholder="Search category, note, method..."
              placeholderTextColor={palette.textMuted}
              value={query}
              onChangeText={setQuery}
              autoFocus
              returnKeyType="search"
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={palette.textMuted} />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={8} style={styles.cancelBtn}>
            <Text style={[styles.cancelText, { color: palette.textPrimary }]}>Done</Text>
          </TouchableOpacity>
        </View>

        {/* Summary Line */}
        {!loading && (
          <View style={styles.metaRow}>
            <Text style={[styles.metaLabel, { color: palette.textSecondary }]}>
              {query.trim()
                ? `${filtered.length} ${filtered.length === 1 ? 'result' : 'results'}`
                : 'Recent expenses'}
            </Text>
            <Text style={[styles.metaTotal, { color: palette.textPrimary }]}>
              ₹{totalMatched.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </Text>
          </View>
        )}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="small" color={palette.textPrimary} />
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item, idx) => String(item.id ?? idx)}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={() => (
              <View style={styles.center}>
                <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
                  No matches
                </Text>
                <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                  Try another category name, note, or amount.
                </Text>
              </View>
            )}
            renderItem={({ item, index }) => {
              const catName = item.category?.name || item.category || 'Expense';
              const isFirst = index === 0;
              const isLast = index === filtered.length - 1;
              return (
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => handleOpenEdit(item)}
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
                      {item.description?.trim() ? item.description.trim() : catName}
                    </Text>
                    <Text style={[styles.rowMeta, { color: palette.textSecondary }]}>
                      {catName} · {(item.expense_method || 'UPI').toUpperCase()} ·{' '}
                      {new Date(item.expense_date).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: '2-digit',
                      })}
                    </Text>
                  </View>
                  <Text style={[styles.rowAmount, { color: palette.textPrimary }]}>
                    ₹{Number(item.amount).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        )}

      </SafeAreaView>
    </Modal>
    <ExpenseActionModal
          visible={editorVisible}
          expense={selectedExpense}
          onClose={() => {
            setEditorVisible(false);
            setSelectedExpense(null);
          }}
          onDelete={handleDelete}
          onUpdate={handleUpdate}
          userID={userID}
    />
    </>
  );
};

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  screen: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 12,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'InterRegular',
    padding: 0,
  },
  cancelBtn: {
    paddingVertical: 6,
  },
  cancelText: {
    fontSize: 15,
    fontFamily: 'InterSemiBold',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  metaLabel: {
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  metaTotal: {
    fontSize: 14,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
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
  rowAmount: {
    fontSize: 15,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
  },
  center: {
    paddingVertical: 60,
    alignItems: 'center',
    gap: 6,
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

export default ExpenseSearchModal;
