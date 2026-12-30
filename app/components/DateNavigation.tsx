import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React from 'react';
import { View, Text, StyleSheet, Pressable, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Theme from '@/constants/theme';

interface DateNavigationProps {
  handlePrevDay: () => void;
  handleNextDay: () => void;
  selectedDate: string;
  setOpenModal: (value: boolean) => void;
}

const DateNavigation: React.FC<DateNavigationProps> = ({
  handlePrevDay,
  handleNextDay,
  selectedDate,
  setOpenModal,
}) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const handlePressIn = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  return (
    <View style={styles.container}>
      <Pressable
        onPress={handlePrevDay}
        onPressIn={handlePressIn}
        style={({ pressed }) => [
          styles.navigationButton,
          pressed && styles.buttonPressed,
        ]}
        accessibilityLabel="Previous period"
        accessibilityRole="button"
      >
        <Ionicons name="chevron-back" size={18} color={stylePalette.textPrimary} />
      </Pressable>

      <Pressable
        onPress={() => setOpenModal(true)}
        onPressIn={handlePressIn}
        style={({ pressed }) => [
          styles.dateDisplay,
          pressed && styles.buttonPressed,
        ]}
        accessibilityLabel="Select date"
        accessibilityRole="button"
      >
        <Ionicons name="calendar-outline" size={15} color={stylePalette.textPrimary} />
        <Text style={styles.dateText}>{selectedDate}</Text>
      </Pressable>

      <Pressable
        onPress={handleNextDay}
        onPressIn={handlePressIn}
        style={({ pressed }) => [
          styles.navigationButton,
          pressed && styles.buttonPressed,
        ]}
        accessibilityLabel="Next period"
        accessibilityRole="button"
      >
        <Ionicons name="chevron-forward" size={18} color={stylePalette.textPrimary} />
      </Pressable>
    </View>
  );
};

export default React.memo(DateNavigation);

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 8,
    marginTop: 12,
    marginBottom: 8,
    backgroundColor: palette.surface,
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    borderColor: palette.separator,
    gap: 8,
  },
  navigationButton: {
    borderRadius: Theme.radius.md,
    backgroundColor: palette.surfaceElevated,
    justifyContent: 'center',
    alignItems: 'center',
    width: 42,
    height: 42,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  dateDisplay: {
    flex: 1,
    height: 42,
    paddingHorizontal: 14,
    backgroundColor: palette.surfaceElevated,
    borderRadius: Theme.radius.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  dateText: {
    color: palette.textPrimary,
    fontSize: 15,
    fontFamily: Theme.fonts.semiBold,
    fontVariant: ['tabular-nums'],
  },
  buttonPressed: {
    opacity: 0.7,
  },
}));
