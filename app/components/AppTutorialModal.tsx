import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Easing,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface AppTutorialModalProps {
  visible: boolean;
  onClose: () => void;
}

interface TutorialStep {
  id: string;
  title: string;
  description: string;
  tip: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const STEPS: TutorialStep[] = [
  {
    id: 'add-expense',
    title: 'Log expenses in seconds',
    description:
      'Tap Add expense at the bottom to record spending, pick UPI or Cash, and add optional notes.',
    tip: 'Tip: Type 120+80 in the amount field to see the total live.',
    icon: 'add-circle-outline',
  },
  {
    id: 'categories',
    title: 'Customize your categories',
    description:
      'Single-tap a category to select it, double-tap to rename or delete, and long-press to drag and reorder.',
    tip: 'Tip: Tap + New Category inside the sheet anytime.',
    icon: 'pricetags-outline',
  },
  {
    id: 'swipe',
    title: 'Swipe between 3 views',
    description:
      'Swipe right from Home for Lend & Borrow (with search & activity history). Swipe left for Insights & charts.',
    tip: 'Tip: Tap any person in Lend & Borrow to view their timeline.',
    icon: 'swap-horizontal-outline',
  },
  {
    id: 'settings',
    title: 'Budget, Automation & Sound',
    description:
      'Tap your budget card on Home to set a monthly limit. Open your avatar menu for recurring rules, theme, and sound settings.',
    tip: 'Tip: Toggle Sound Effects off anytime in the Account menu.',
    icon: 'options-outline',
  },
];

const AppTutorialModal: React.FC<AppTutorialModalProps> = ({ visible, onClose }) => {
  const { palette } = useStyleTheme();
  const styles = getStyles(palette);

  const [stepIndex, setStepIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const directionRef = useRef(1);

  useEffect(() => {
    if (visible) {
      directionRef.current = 1;
      setStepIndex(0);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    fadeAnim.setValue(0);
    slideAnim.setValue(18 * directionRef.current);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim, stepIndex, visible]);

  const goToStep = (nextIndex: number) => {
    const bounded = Math.max(0, Math.min(STEPS.length - 1, nextIndex));
    directionRef.current = bounded >= stepIndex ? 1 : -1;
    setStepIndex(bounded);
  };

  const current = STEPS[stepIndex];
  const isLast = stepIndex === STEPS.length - 1;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.card}>
          {/* Top Row */}
          <View style={styles.headerRow}>
            <Text style={styles.stepLabel}>
              {stepIndex + 1} / {STEPS.length}
            </Text>
            <TouchableOpacity onPress={onClose} style={styles.skipBtn} hitSlop={8}>
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          </View>

          {/* Animated Step Content */}
          <Animated.View
            style={[
              styles.content,
              {
                opacity: fadeAnim,
                transform: [{ translateX: slideAnim }],
              },
            ]}
          >
            <View style={styles.iconCircle}>
              <Ionicons name={current.icon} size={34} color={palette.accent} />
            </View>
            <Text style={styles.title}>{current.title}</Text>
            <Text style={styles.description}>{current.description}</Text>

            <View style={styles.tipBox}>
              <Ionicons name="bulb-outline" size={15} color={palette.accent} />
              <Text style={styles.tipText}>{current.tip}</Text>
            </View>
          </Animated.View>

          {/* Progress Dots */}
          <View style={styles.dotsRow}>
            {STEPS.map((s, idx) => {
              const active = idx === stepIndex;
              return (
                <View
                  key={s.id}
                  style={[
                    styles.dot,
                    active
                      ? { width: 22, backgroundColor: palette.accent }
                      : { width: 6, backgroundColor: palette.separator },
                  ]}
                />
              );
            })}
          </View>

          {/* Controls */}
          <View style={styles.footerRow}>
            {stepIndex > 0 ? (
              <TouchableOpacity
                style={styles.backBtn}
                activeOpacity={0.75}
                onPress={() => goToStep(stepIndex - 1)}
              >
                <Text style={styles.backBtnText}>Back</Text>
              </TouchableOpacity>
            ) : (
              <View style={{ flex: 1 }} />
            )}

            <TouchableOpacity
              style={styles.nextBtn}
              activeOpacity={0.8}
              onPress={() => {
                if (isLast) {
                  onClose();
                } else {
                  goToStep(stepIndex + 1);
                }
              }}
            >
              <Text style={styles.nextBtnText}>{isLast ? 'Get Started' : 'Next'}</Text>
              <Ionicons
                name={isLast ? 'checkmark' : 'arrow-forward'}
                size={16}
                color={palette.onAccent}
              />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default AppTutorialModal;

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: palette.surfaceOverlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: palette.surface,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: palette.separator,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  stepLabel: {
    color: palette.textMuted,
    fontSize: 12.5,
    fontFamily: 'InterBold',
    letterSpacing: 0.4,
  },
  skipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: palette.surfaceElevated,
  },
  skipText: {
    color: palette.textSecondary,
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  content: {
    alignItems: 'center',
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: palette.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {
    color: palette.textPrimary,
    fontSize: 20,
    fontFamily: 'InterBold',
    textAlign: 'center',
    letterSpacing: -0.3,
    marginBottom: 8,
  },
  description: {
    color: palette.textSecondary,
    fontSize: 14,
    fontFamily: 'InterRegular',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 16,
  },
  tipBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 18,
  },
  tipText: {
    flex: 1,
    color: palette.textPrimary,
    fontSize: 12.5,
    fontFamily: 'InterSemiBold',
    lineHeight: 17,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 18,
  },
  dot: {
    height: 6,
    borderRadius: 999,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: palette.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnText: {
    color: palette.textPrimary,
    fontSize: 14.5,
    fontFamily: 'InterSemiBold',
  },
  nextBtn: {
    flex: 1.4,
    height: 48,
    borderRadius: 14,
    backgroundColor: palette.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  nextBtnText: {
    color: palette.onAccent,
    fontSize: 14.5,
    fontFamily: 'InterBold',
  },
}));
