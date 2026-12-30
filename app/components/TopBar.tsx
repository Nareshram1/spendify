import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Theme from '@/constants/theme';

interface TopBarProps {
  selectOptions: string;
  setSelectOptions: (value: string) => void;
}

const options = [
  { label: 'Day', value: 'day' },
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
  { label: 'Year', value: 'year' },
  { label: 'Custom', value: 'custom' },
];

const TopBar: React.FC<TopBarProps> = ({ selectOptions, setSelectOptions }) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const [modalVisible, setModalVisible] = useState(false);

  const handleSelectOption = (value: string) => {
    setSelectOptions(value);
    setModalVisible(false);
  };

  const selectedLabel = options.find(
    (option) => option.value === selectOptions
  )?.label;

  return (
    <View style={styles.topBar}>
      <Text style={styles.mainText}>Insights</Text>

      <TouchableOpacity
        style={styles.customPickerButton}
        onPress={() => setModalVisible(true)}
        activeOpacity={0.78}
      >
        <Text style={styles.customPickerButtonText}>{selectedLabel}</Text>
        <Ionicons name="chevron-down" size={16} color={stylePalette.textSecondary} />
      </TouchableOpacity>

      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPressOut={() => setModalVisible(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalHeading}>Time range</Text>
            <FlatList
              data={options}
              keyExtractor={(item) => item.value}
              renderItem={({ item }) => {
                const isSelected = selectOptions === item.value;
                return (
                  <TouchableOpacity
                    style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                    onPress={() => handleSelectOption(item.value)}
                  >
                    <Text
                      style={[
                        styles.modalItemText,
                        isSelected && styles.modalSelectedItemText,
                      ]}
                    >
                      {item.label}
                    </Text>
                    {isSelected && (
                      <Ionicons name="checkmark" size={16} color={stylePalette.textPrimary} />
                    )}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

export default TopBar;

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  topBar: {
    paddingVertical: 12,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: palette.bg,
  },
  mainText: {
    color: palette.textPrimary,
    fontSize: 22,
    fontFamily: Theme.fonts.bold,
    letterSpacing: -0.4,
  },
  customPickerButton: {
    backgroundColor: palette.surfaceElevated,
    borderRadius: Theme.radius.md,
    height: 38,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  customPickerButtonText: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: Theme.fonts.semiBold,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: palette.surfaceOverlay,
    padding: 24,
  },
  modalContent: {
    backgroundColor: palette.surface,
    borderRadius: Theme.radius.lg,
    padding: 12,
    width: 240,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  modalHeading: {
    color: palette.textMuted,
    fontSize: 11,
    fontFamily: Theme.fonts.semiBold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 8,
  },
  modalItem: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: Theme.radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalItemSelected: {
    backgroundColor: palette.surfaceElevated,
  },
  modalItemText: {
    fontSize: 14,
    fontFamily: Theme.fonts.semiBold,
    color: palette.textPrimary,
  },
  modalSelectedItemText: {
    color: palette.textPrimary,
  },
}));
