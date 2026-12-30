import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
  Keyboard,
} from 'react-native';
import DatePicker from 'react-native-modern-datepicker';
import { getCategoriesForUser } from '@/utils/database';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { AnimatedPressable } from './AnimatedPrimitives';

type Category = {
  id: string;
  name: string;
  user_id: string;
};

interface ExpenseActionModalProps {
  visible: boolean;
  expense: any;
  onClose: () => void;
  onDelete: () => void;
  onUpdate: (updatedExpense: any) => void;
  userID: string;
}

const toDateKey = (value: any): string => {
  if (!value) return new Date().toISOString().slice(0, 10);
  const str = typeof value === 'string' ? value : value.toISOString();
  return str.slice(0, 10);
};

const ExpenseActionModal: React.FC<ExpenseActionModalProps> = ({
  visible,
  expense,
  onClose,
  onDelete,
  onUpdate,
  userID,
}) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const { palette } = useAppTheme();
  const [categories, setCategories] = useState<Category[]>([]);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [method, setMethod] = useState('upi');
  const [dateKey, setDateKey] = useState('');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [draftDate, setDraftDate] = useState('');

  useEffect(() => {
    if (!expense || !visible) return;

    setAmount(String(expense.amount ?? ''));
    setDescription(expense.description ? String(expense.description) : '');
    setMethod(String(expense.expense_method || 'upi').toLowerCase());
    setDateKey(toDateKey(expense.expense_date));
    setDatePickerOpen(false);

    const fetchCategories = async () => {
      try {
        const cats = await getCategoriesForUser(userID);
        setCategories(cats);
        const matched =
          cats.find((c) => String(c.id) === String(expense.category_id)) ||
          cats.find((c) => c.name === expense.category);
        setCategoryId(matched ? String(matched.id) : String(expense.category_id ?? ''));
      } catch (err) {
        console.error('Error loading categories:', err);
      }
    };

    if (userID) {
      fetchCategories();
    }
  }, [expense, userID, visible]);

  const handleSave = async () => {
    const parsed = parseFloat(amount);
    if (!amount.trim() || isNaN(parsed) || parsed <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid positive amount.');
      return;
    }
    if (!categoryId) {
      Alert.alert('Missing Category', 'Please select a category.');
      return;
    }

    const updatedExpense = {
      ...expense,
      amount: parsed,
      category_id: categoryId,
      category: categories.find((c) => String(c.id) === String(categoryId))?.name ?? expense?.category,
      expense_method: method,
      description: description.trim() || undefined,
      expense_date: `${dateKey}T10:00:00.000Z`,
    };
    await onUpdate(updatedExpense);
  };

  const formattedDate = dateKey
    ? new Date(`${dateKey}T00:00:00.000Z`).toLocaleDateString('en-GB', {
        timeZone: 'UTC',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => (datePickerOpen ? setDatePickerOpen(false) : onClose())}
    >
      <View style={[styles.overlay, { backgroundColor: palette.surfaceOverlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardWrap}
        >
          <View style={[styles.sheet, { backgroundColor: palette.bg }]}>
            <View style={[styles.handle, { backgroundColor: palette.textMuted }]} />

            {/* Header: Close | Title | Subtle Delete Icon */}
            <View style={styles.header}>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.headerIconBtn, { backgroundColor: palette.surfaceElevated }]}
                hitSlop={8}
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={18} color={palette.textSecondary} />
              </TouchableOpacity>
              <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
                Edit Expense
              </Text>
              <TouchableOpacity
                onPress={onDelete}
                style={[styles.headerIconBtn, { backgroundColor: palette.dangerSoft }]}
                hitSlop={8}
                accessibilityLabel="Delete expense"
              >
                <Ionicons name="trash-outline" size={18} color={palette.danger} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
            >
              {/* Hero Amount Field */}
              <View style={[styles.amountCard, { backgroundColor: palette.surface, borderColor: palette.separator }]}>
                <Text style={[styles.currency, { color: palette.textMuted }]}>₹</Text>
                <TextInput
                  style={[styles.amountInput, { color: palette.textPrimary }]}
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={palette.textMuted}
                />
              </View>

              {/* Grouped Details Section */}
              <View style={[styles.group, { backgroundColor: palette.surface, borderColor: palette.separator }]}>
                <View
                  style={[
                    styles.groupRow,
                    { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.separator },
                  ]}
                >
                  <Text style={[styles.rowLabel, { color: palette.textSecondary }]}>Note</Text>
                  <TextInput
                    style={[styles.rowInput, { color: palette.textPrimary }]}
                    value={description}
                    onChangeText={setDescription}
                    placeholder="Optional description"
                    placeholderTextColor={palette.textMuted}
                  />
                </View>

                <TouchableOpacity
                  style={[
                    styles.groupRow,
                    { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.separator },
                  ]}
                  onPress={() => {
                    Keyboard.dismiss();
                    setDraftDate(dateKey.replace(/-/g, '/'));
                    setDatePickerOpen(true);
                  }}
                >
                  <Text style={[styles.rowLabel, { color: palette.textSecondary }]}>Date</Text>
                  <View style={styles.rowValueWrap}>
                    <Text style={[styles.rowValue, { color: palette.textPrimary }]}>
                      {formattedDate}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                  </View>
                </TouchableOpacity>

                <View style={styles.groupRow}>
                  <Text style={[styles.rowLabel, { color: palette.textSecondary }]}>Method</Text>
                  <View style={[styles.segmentTrack, { backgroundColor: palette.surfaceElevated }]}>
                    {['upi', 'cash'].map((m) => {
                      const active = method === m;
                      return (
                        <TouchableOpacity
                          key={m}
                          style={[
                            styles.segmentBtn,
                            active && { backgroundColor: palette.accent },
                          ]}
                          onPress={() => setMethod(m)}
                        >
                          <Text
                            style={[
                              styles.segmentText,
                              { color: active ? palette.onAccent : palette.textSecondary },
                            ]}
                          >
                            {m.toUpperCase()}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>

              {/* Categories */}
              <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
                Category
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {categories.map((cat) => {
                  const selected = String(cat.id) === String(categoryId);
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected ? palette.accentSoft : palette.surface,
                          borderColor: selected ? palette.accent : palette.separator,
                        },
                      ]}
                      onPress={() => setCategoryId(String(cat.id))}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: selected ? palette.accent : palette.textPrimary },
                        ]}
                      >
                        {cat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Primary CTA: Save Changes */}
              <AnimatedPressable
                style={[styles.saveBtn, { backgroundColor: palette.accent, shadowColor: palette.accent }]}
                onPress={handleSave}
                scaleTo={0.97}
              >
                <Ionicons name="checkmark-circle-outline" size={20} color={palette.onAccent} />
                <Text style={[styles.saveBtnText, { color: palette.onAccent }]}>
                  Save Changes
                </Text>
              </AnimatedPressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>

        {datePickerOpen && (
          <View style={[styles.pickerOverlay, { backgroundColor: palette.surfaceOverlay }]}>
            <View style={[styles.pickerCard, { backgroundColor: palette.surface }]}>
              <DatePicker
                mode="calendar"
                current={dateKey.replace(/-/g, '/')}
                selected={dateKey.replace(/-/g, '/')}
                onSelectedChange={setDraftDate}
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
              <TouchableOpacity
                style={[styles.pickerDoneBtn, { backgroundColor: palette.accent }]}
                onPress={() => {
                  setDateKey(draftDate.replace(/\//g, '-'));
                  setDatePickerOpen(false);
                }}
              >
                <Text style={[styles.pickerDoneText, { color: palette.onAccent }]}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  keyboardWrap: {
    width: '100%',
    maxHeight: '88%',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingBottom: 28,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    opacity: 0.35,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: 'InterBold',
    letterSpacing: -0.3,
  },
  body: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 16,
  },
  amountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  currency: {
    fontSize: 30,
    fontFamily: 'InterSemiBold',
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 32,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.8,
    padding: 0,
  },
  group: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    minHeight: 52,
    gap: 12,
  },
  rowLabel: {
    fontSize: 15,
    fontFamily: 'InterRegular',
    width: 72,
  },
  rowInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'InterRegular',
    textAlign: 'right',
    paddingVertical: 12,
  },
  rowValueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rowValue: {
    fontSize: 15,
    fontFamily: 'InterSemiBold',
  },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  segmentBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  segmentText: {
    fontSize: 12,
    fontFamily: 'InterBold',
  },
  sectionLabel: {
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    paddingHorizontal: 4,
    marginBottom: -6,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  saveBtn: {
    borderRadius: 16,
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  saveBtnText: {
    fontSize: 16,
    fontFamily: 'InterBold',
  },
  pickerOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  pickerCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 22,
    padding: 16,
  },
  pickerDoneBtn: {
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  pickerDoneText: {
    fontSize: 15,
    fontFamily: 'InterBold',
  },
}));

export default ExpenseActionModal;
