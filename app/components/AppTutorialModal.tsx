import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

interface AppTutorialModalProps {
  visible: boolean;
  onClose: () => void;
}

interface SpotlightStep {
  id: string;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  // Spotlight box position relative to screen
  spotlight: {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
    width: number;
    height: number;
    borderRadius: number;
  };
  tooltipPosition: 'below' | 'above' | 'center';
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const AppTutorialModal: React.FC<AppTutorialModalProps> = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (visible) {
      setStepIndex(0);
    }
  }, [visible]);

  const topOffset = insets.top;
  const bottomOffset = insets.bottom;

  const steps: SpotlightStep[] = [
    {
      id: 'add-expense',
      title: 'Log Expenses in Seconds',
      description:
        'Tap New Expense here anytime to log an amount, pick a payment method, and drag categories to reorder them.',
      icon: 'add-circle-outline',
      accent: '#0ac7b8',
      spotlight: {
        bottom: bottomOffset + 12,
        left: 16,
        width: SCREEN_WIDTH - 32,
        height: 58,
        borderRadius: 16,
      },
      tooltipPosition: 'above',
    },
    {
      id: 'overview',
      title: "Today's Overview & Budget",
      description:
        'See your daily spending, monthly budget progress, and projected balance. Tap any category card to edit or delete.',
      icon: 'wallet-outline',
      accent: '#FEAE65',
      spotlight: {
        top: topOffset + 76,
        left: 16,
        width: SCREEN_WIDTH - 32,
        height: Math.min(260, SCREEN_HEIGHT * 0.34),
        borderRadius: 20,
      },
      tooltipPosition: 'below',
    },
    {
      id: 'swipe',
      title: 'Swipe for Lent & Insights',
      description:
        'Swipe right for Lent & Borrowed tracking. Swipe left for Donut Category Breakdown, Spending Dynamics, and AI Insights.',
      icon: 'swap-horizontal-outline',
      accent: '#8B7CFF',
      spotlight: {
        top: SCREEN_HEIGHT * 0.42,
        left: 12,
        width: SCREEN_WIDTH - 24,
        height: 90,
        borderRadius: 20,
      },
      tooltipPosition: 'center',
    },
    {
      id: 'profile',
      title: 'Account, Automation & Tools',
      description:
        'Tap your profile avatar for Manage Account, recurring Automation, Advanced Tools (merge/move categories), and this tutorial.',
      icon: 'person-circle-outline',
      accent: '#64C2A6',
      spotlight: {
        top: topOffset + 8,
        right: 14,
        width: 52,
        height: 52,
        borderRadius: 26,
      },
      tooltipPosition: 'below',
    },
  ];

  const current = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;

  // Compute tooltip vertical placement so it never overlaps the spotlight
  const getTooltipStyle = () => {
    if (current.tooltipPosition === 'above' && current.spotlight.bottom !== undefined) {
      return {
        bottom: current.spotlight.bottom + current.spotlight.height + 18,
      };
    }
    if (current.tooltipPosition === 'below' && current.spotlight.top !== undefined) {
      return {
        top: current.spotlight.top + current.spotlight.height + 16,
      };
    }
    return {
      top: SCREEN_HEIGHT * 0.56,
    };
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      statusBarTranslucent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay} pointerEvents="box-none">
        {/* Dimmed Backdrop */}
        <View style={styles.backdrop} />

        {/* Glowing Spotlight Highlight over real UI */}
        <View
          pointerEvents="none"
          style={[
            styles.spotlightBox,
            current.spotlight,
            {
              borderColor: current.accent,
              backgroundColor: current.accent + '14',
            },
          ]}
        />

        {/* Swipe Indicator Arrows for Step 3 */}
        {current.id === 'swipe' && (
          <View
            pointerEvents="none"
            style={[styles.swipeHintRow, { top: (current.spotlight.top || 0) + 28 }]}
          >
            <View style={styles.swipeSide}>
              <Ionicons name="chevron-back" size={22} color="#8B7CFF" />
              <Text style={styles.swipeSideText}>Lent</Text>
            </View>
            <View style={styles.swipeSide}>
              <Text style={styles.swipeSideText}>Insights</Text>
              <Ionicons name="chevron-forward" size={22} color="#8B7CFF" />
            </View>
          </View>
        )}

        {/* Floating Tooltip Card */}
        <View style={[styles.tooltipCard, getTooltipStyle(), { borderColor: current.accent + '55' }]}>
          <View style={styles.cardHeader}>
            <View style={styles.badgeRow}>
              <View style={[styles.iconPill, { backgroundColor: current.accent + '22' }]}>
                <Ionicons name={current.icon} size={18} color={current.accent} />
              </View>
              <Text style={styles.stepCounter}>
                Step {stepIndex + 1} of {steps.length}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.skipBtn} hitSlop={10}>
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.title}>{current.title}</Text>
          <Text style={styles.description}>{current.description}</Text>

          <View style={styles.footerRow}>
            <View style={styles.dotsRow}>
              {steps.map((s, idx) => (
                <View
                  key={s.id}
                  style={[
                    styles.dot,
                    idx === stepIndex
                      ? { width: 18, backgroundColor: current.accent }
                      : { width: 6, backgroundColor: '#3A3256' },
                  ]}
                />
              ))}
            </View>

            <View style={styles.btnGroup}>
              {stepIndex > 0 && (
                <TouchableOpacity
                  style={styles.backBtn}
                  onPress={() => setStepIndex((prev) => prev - 1)}
                >
                  <Text style={styles.backBtnText}>Back</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.nextBtn, { backgroundColor: current.accent }]}
                onPress={() => {
                  if (isLast) {
                    onClose();
                  } else {
                    setStepIndex((prev) => prev + 1);
                  }
                }}
              >
                <Text style={styles.nextBtnText}>{isLast ? 'Done' : 'Next'}</Text>
                <Ionicons
                  name={isLast ? 'checkmark' : 'arrow-forward'}
                  size={15}
                  color="#171223"
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default AppTutorialModal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(12, 9, 20, 0.78)',
  },
  spotlightBox: {
    position: 'absolute',
    borderWidth: 2.5,
  },
  swipeHintRow: {
    position: 'absolute',
    left: 28,
    right: 28,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  swipeSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(139, 124, 255, 0.18)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  swipeSideText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  tooltipCard: {
    position: 'absolute',
    left: 18,
    right: 18,
    backgroundColor: '#211B33',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconPill: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCounter: {
    color: '#A7A2C2',
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  skipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#2B2342',
  },
  skipText: {
    color: '#C8BFFF',
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 18,
    fontFamily: 'InterBold',
    marginBottom: 6,
  },
  description: {
    color: '#C2BDD9',
    fontSize: 13.5,
    fontFamily: 'InterRegular',
    lineHeight: 20,
    marginBottom: 14,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
  btnGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#2B2342',
  },
  backBtnText: {
    color: '#C8BFFF',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  nextBtnText: {
    color: '#171223',
    fontSize: 13,
    fontFamily: 'InterBold',
  },
});
