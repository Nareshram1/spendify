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
  Switch,
  Pressable,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { getCategoriesForUser } from '../../utils/database';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  RecurringExpenseModalProps,
  RecurringExpenseFormData,
  RecurrenceInterval,
  CustomIntervalUnit,
  EndCondition,
} from '../../utils/recurringExpenseTypes';
import { AnimatedPressable } from './AnimatedPrimitives';

type Category = {
  id: string;
  name: string;
  user_id: string;
};

const RecurringExpenseModal: React.FC<RecurringExpenseModalProps> = ({
  visible,
  recurringExpense,
  onClose,
  onSave,
  onDelete,
  userID,
}) => {
  const { palette } = useStyleTheme();
  const styles = getStyles(palette);
  const insets = useSafeAreaInsets();

  const [categories, setCategories] = useState<Category[]>([]);
  const [formData, setFormData] = useState<RecurringExpenseFormData>({
    amount: '',
    category_id: '',
    description: '',
    start_date: new Date().toISOString().split('T')[0],
    recurrence_interval: 'monthly',
    custom_interval_value: '1',
    custom_interval_unit: 'weeks',
    end_condition: 'never',
    end_date: '',
    occurrence_count: '12',
  });
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const cats = await getCategoriesForUser(userID);
        setCategories(cats);

        if (recurringExpense) {
          setFormData({
            amount: recurringExpense.amount.toString(),
            category_id: String(recurringExpense.category_id),
            description: recurringExpense.description,
            start_date: recurringExpense.start_date
              ? recurringExpense.start_date.split('T')[0]
              : new Date().toISOString().split('T')[0],
            recurrence_interval: recurringExpense.recurrence_interval,
            custom_interval_value: recurringExpense.custom_interval_value?.toString() || '1',
            custom_interval_unit: recurringExpense.custom_interval_unit || 'weeks',
            end_condition: recurringExpense.end_condition,
            end_date: recurringExpense.end_date ? recurringExpense.end_date.split('T')[0] : '',
            occurrence_count: recurringExpense.occurrence_count?.toString() || '12',
          });
          setIsActive(recurringExpense.is_active);
        } else {
          setFormData({
            amount: '',
            category_id: cats.length > 0 ? String(cats[0].id) : '',
            description: '',
            start_date: new Date().toISOString().split('T')[0],
            recurrence_interval: 'monthly',
            custom_interval_value: '1',
            custom_interval_unit: 'weeks',
            end_condition: 'never',
            end_date: '',
            occurrence_count: '12',
          });
          setIsActive(true);
        }
      } catch (err) {
        console.error('Error fetching categories:', err);
        Alert.alert('Error', 'Failed to load categories.');
      }
    };

    if (userID && visible) {
      fetchCategories();
    }
  }, [userID, recurringExpense, visible]);

  const handleSave = async () => {
    try {
      if (!formData.amount || isNaN(parseFloat(formData.amount)) || parseFloat(formData.amount) <= 0) {
        Alert.alert('Invalid Amount', 'Please enter a valid positive amount.');
        return;
      }
      if (!formData.category_id) {
        Alert.alert('Missing Category', 'Please select a category.');
        return;
      }
      if (!formData.description.trim()) {
        Alert.alert('Missing Description', 'Please enter a description.');
        return;
      }

      if (formData.recurrence_interval === 'custom') {
        const customValue = parseInt(formData.custom_interval_value);
        if (isNaN(customValue) || customValue <= 0) {
          Alert.alert('Invalid Interval', 'Please enter a valid interval value.');
          return;
        }
      }

      if (formData.end_condition === 'on_date') {
        if (!formData.end_date) {
          Alert.alert('Missing End Date', 'Please select an end date.');
          return;
        }
        const endDate = new Date(formData.end_date);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (endDate < today) {
          Alert.alert('Invalid Date', 'End date must be in the future.');
          return;
        }
      }

      if (formData.end_condition === 'after_occurrences') {
        const count = parseInt(formData.occurrence_count);
        if (isNaN(count) || count <= 0) {
          Alert.alert('Invalid Count', 'Please enter a valid occurrence count.');
          return;
        }
      }

      const expenseData: any = {
        amount: parseFloat(formData.amount),
        category_id: formData.category_id,
        description: formData.description.trim(),
        start_date: new Date(formData.start_date).toISOString(),
        recurrence_interval: formData.recurrence_interval,
        end_condition: formData.end_condition,
        is_active: isActive,
      };

      if (recurringExpense) {
        expenseData.id = recurringExpense.id;
      }
      if (formData.recurrence_interval === 'custom') {
        expenseData.custom_interval_value = parseInt(formData.custom_interval_value);
        expenseData.custom_interval_unit = formData.custom_interval_unit;
      }
      if (formData.end_condition === 'on_date') {
        expenseData.end_date = new Date(formData.end_date).toISOString();
      }
      if (formData.end_condition === 'after_occurrences') {
        expenseData.occurrence_count = parseInt(formData.occurrence_count);
      }

      await onSave(expenseData);
      onClose();
    } catch (err) {
      console.error('Error saving recurring expense:', err);
      Alert.alert('Error', 'Failed to save recurring expense. Please try again.');
    }
  };

  const handleDelete = async () => {
    if (!recurringExpense || !onDelete) return;
    Alert.alert(
      'Delete Rule',
      'Delete this recurring rule? Previously logged expenses will be kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await onDelete(recurringExpense.id);
            onClose();
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardWrap}
        >
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.handle} />

            {/* Header: Close | Title | Delete (edit mode only) */}
            <View style={styles.header}>
              <TouchableOpacity onPress={onClose} style={styles.headerIconBtn} hitSlop={8}>
                <Ionicons name="close" size={18} color={palette.textSecondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>
                {recurringExpense ? 'Edit Rule' : 'New Recurring Rule'}
              </Text>
              {recurringExpense && onDelete ? (
                <TouchableOpacity
                  onPress={handleDelete}
                  style={[styles.headerIconBtn, { backgroundColor: palette.dangerSoft }]}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={18} color={palette.danger} />
                </TouchableOpacity>
              ) : (
                <View style={{ width: 34 }} />
              )}
            </View>

            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Amount Hero */}
              <View style={styles.amountCard}>
                <Text style={styles.currency}>₹</Text>
                <TextInput
                  value={formData.amount}
                  onChangeText={(text) =>
                    setFormData({ ...formData, amount: text.replace(/[^0-9.]/g, '') })
                  }
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={palette.textMuted}
                  style={styles.amountInput}
                />
              </View>

              {/* Description */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Description</Text>
                <TextInput
                  value={formData.description}
                  onChangeText={(text) => setFormData({ ...formData, description: text })}
                  placeholder="e.g., Monthly rent, Netflix, Gym"
                  placeholderTextColor={palette.textMuted}
                  style={styles.textInput}
                  maxLength={100}
                />
              </View>

              {/* Category */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Category</Text>
                <View style={styles.pickerWrapper}>
                  <Picker
                    selectedValue={formData.category_id}
                    onValueChange={(value) =>
                      setFormData({ ...formData, category_id: String(value) })
                    }
                    style={styles.picker}
                    dropdownIconColor={palette.textSecondary}
                    itemStyle={styles.pickerItem}
                  >
                    {categories.length === 0 ? (
                      <Picker.Item label="No categories available" value="" enabled={false} color={palette.textMuted} />
                    ) : (
                      categories.map((cat) => (
                        <Picker.Item
                          key={cat.id}
                          value={String(cat.id)}
                          label={cat.name}
                          color={Platform.OS === 'android' ? palette.textPrimary : undefined}
                        />
                      ))
                    )}
                  </Picker>
                </View>
              </View>

              {/* Start Date & Repeat */}
              <View style={styles.twoColRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Start Date</Text>
                  <TextInput
                    value={formData.start_date}
                    onChangeText={(text) => setFormData({ ...formData, start_date: text })}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={palette.textMuted}
                    style={styles.textInput}
                  />
                </View>

                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Repeat</Text>
                  <View style={styles.pickerWrapper}>
                    <Picker
                      selectedValue={formData.recurrence_interval}
                      onValueChange={(value: RecurrenceInterval) =>
                        setFormData({ ...formData, recurrence_interval: value })
                      }
                      style={styles.picker}
                      dropdownIconColor={palette.textSecondary}
                      itemStyle={styles.pickerItem}
                    >
                      <Picker.Item label="Daily" value="daily" />
                      <Picker.Item label="Weekly" value="weekly" />
                      <Picker.Item label="Monthly" value="monthly" />
                      <Picker.Item label="Yearly" value="yearly" />
                      <Picker.Item label="Custom" value="custom" />
                    </Picker>
                  </View>
                </View>
              </View>

              {formData.recurrence_interval === 'custom' && (
                <View style={styles.twoColRow}>
                  <View style={[styles.inputGroup, { flex: 1 }]}>
                    <Text style={styles.inputLabel}>Every</Text>
                    <TextInput
                      value={formData.custom_interval_value}
                      onChangeText={(text) =>
                        setFormData({ ...formData, custom_interval_value: text.replace(/[^0-9]/g, '') })
                      }
                      keyboardType="numeric"
                      placeholder="1"
                      placeholderTextColor={palette.textMuted}
                      style={styles.textInput}
                    />
                  </View>
                  <View style={[styles.inputGroup, { flex: 1.4 }]}>
                    <Text style={styles.inputLabel}>Unit</Text>
                    <View style={styles.pickerWrapper}>
                      <Picker
                        selectedValue={formData.custom_interval_unit}
                        onValueChange={(value: CustomIntervalUnit) =>
                          setFormData({ ...formData, custom_interval_unit: value })
                        }
                        style={styles.picker}
                        dropdownIconColor={palette.textSecondary}
                        itemStyle={styles.pickerItem}
                      >
                        <Picker.Item label="Days" value="days" />
                        <Picker.Item label="Weeks" value="weeks" />
                        <Picker.Item label="Months" value="months" />
                        <Picker.Item label="Years" value="years" />
                      </Picker>
                    </View>
                  </View>
                </View>
              )}

              {/* End Condition */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>End Condition</Text>
                <View style={styles.pickerWrapper}>
                  <Picker
                    selectedValue={formData.end_condition}
                    onValueChange={(value: EndCondition) =>
                      setFormData({ ...formData, end_condition: value })
                    }
                    style={styles.picker}
                    dropdownIconColor={palette.textSecondary}
                    itemStyle={styles.pickerItem}
                  >
                    <Picker.Item label="Never" value="never" />
                    <Picker.Item label="On Date" value="on_date" />
                    <Picker.Item label="After Occurrences" value="after_occurrences" />
                  </Picker>
                </View>
              </View>

              {formData.end_condition === 'on_date' && (
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>End Date</Text>
                  <TextInput
                    value={formData.end_date}
                    onChangeText={(text) => setFormData({ ...formData, end_date: text })}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={palette.textMuted}
                    style={styles.textInput}
                  />
                </View>
              )}

              {formData.end_condition === 'after_occurrences' && (
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Number of Times</Text>
                  <TextInput
                    value={formData.occurrence_count}
                    onChangeText={(text) =>
                      setFormData({ ...formData, occurrence_count: text.replace(/[^0-9]/g, '') })
                    }
                    keyboardType="numeric"
                    placeholder="12"
                    placeholderTextColor={palette.textMuted}
                    style={styles.textInput}
                  />
                </View>
              )}

              {/* Active Toggle */}
              <View style={styles.switchCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Active</Text>
                  <Text style={styles.helperText}>
                    {isActive ? 'Automatically logs when due' : 'Paused — no expenses logged'}
                  </Text>
                </View>
                <Switch
                  value={isActive}
                  onValueChange={setIsActive}
                  trackColor={{ false: palette.surfaceElevated, true: palette.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </ScrollView>

            {/* Pinned Primary Save Footer (never clipped) */}
            <View style={styles.footer}>
              <AnimatedPressable style={styles.saveBtn} onPress={handleSave} scaleTo={0.97}>
                <Ionicons name="checkmark-circle-outline" size={20} color={palette.onAccent} />
                <Text style={styles.saveBtnText}>
                  {recurringExpense ? 'Save Changes' : 'Create Rule'}
                </Text>
              </AnimatedPressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: palette.surfaceOverlay,
    justifyContent: 'flex-end',
  },
  keyboardWrap: {
    width: '100%',
    maxHeight: '90%',
  },
  sheet: {
    backgroundColor: palette.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    maxHeight: '100%',
  },
  scrollView: {
    flexShrink: 1,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.separator,
    backgroundColor: palette.bg,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.textMuted,
    opacity: 0.35,
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: palette.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
    letterSpacing: -0.3,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 18,
    gap: 14,
  },
  amountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.separator,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  currency: {
    fontSize: 28,
    fontFamily: 'InterSemiBold',
    color: palette.textMuted,
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 30,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
    fontVariant: ['tabular-nums'],
    padding: 0,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    color: palette.textSecondary,
    fontSize: 12.5,
    fontFamily: 'InterSemiBold',
    paddingHorizontal: 2,
  },
  textInput: {
    borderWidth: 1,
    borderColor: palette.separator,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: 'InterRegular',
    backgroundColor: palette.surface,
    color: palette.textPrimary,
    height: 48,
  },
  pickerWrapper: {
    borderWidth: 1,
    borderColor: palette.separator,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: palette.surface,
    height: 48,
    justifyContent: 'center',
  },
  picker: {
    color: palette.textPrimary,
    height: 48,
    width: '100%',
  },
  pickerItem: {
    color: palette.textPrimary,
    fontSize: 15,
  },
  switchCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.separator,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  switchTitle: {
    color: palette.textPrimary,
    fontSize: 15,
    fontFamily: 'InterSemiBold',
  },
  helperText: {
    color: palette.textMuted,
    fontSize: 12,
    fontFamily: 'InterRegular',
    marginTop: 2,
  },
  saveBtn: {
    backgroundColor: palette.accent,
    borderRadius: 16,
    height: 52,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  saveBtnText: {
    color: palette.onAccent,
    fontFamily: 'InterBold',
    fontSize: 16,
  },
}));

export default RecurringExpenseModal;
