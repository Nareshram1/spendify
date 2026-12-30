import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import { StyleSheet, Text, View, Pressable, TouchableOpacity } from 'react-native';
import React from 'react';
import { Avatar } from 'react-native-paper';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/useAppTheme';

type setStateType = (value: boolean) => void;
interface AppBarProp {
  setProfileModalVisible: setStateType;
  onOpenSearch?: () => void;
}

const AppBar: React.FC<AppBarProp> = ({ setProfileModalVisible, onOpenSearch }) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const { palette, isDark, toggleTheme } = useAppTheme();

  return (
    <View style={[styles.appBar, { backgroundColor: palette.bg }]}>
      <Pressable onPress={() => router.replace('/user')} hitSlop={8}>
        <Text style={[styles.appNameText, { color: palette.textPrimary }]}>Spendify</Text>
      </Pressable>

      <View style={styles.rightActions}>
        {onOpenSearch && (
          <TouchableOpacity
            onPress={onOpenSearch}
            style={[styles.iconBtn, { backgroundColor: palette.surface }]}
            hitSlop={6}
            accessibilityLabel="Search expenses"
          >
            <Ionicons name="search" size={18} color={palette.textPrimary} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={toggleTheme}
          style={[styles.iconBtn, { backgroundColor: palette.surface }]}
          hitSlop={6}
          accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          <Ionicons
            name={isDark ? 'sunny-outline' : 'moon-outline'}
            size={18}
            color={palette.textPrimary}
          />
        </TouchableOpacity>
        <Pressable onPress={() => setProfileModalVisible(true)} hitSlop={8}>
          <Avatar.Image size={34} source={require('../../assets/images/batman.png')} />
        </Pressable>
      </View>
    </View>
  );
};

export default AppBar;

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
  },
  appNameText: {
    fontFamily: 'InterBold',
    fontSize: 26,
    letterSpacing: -0.8,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
