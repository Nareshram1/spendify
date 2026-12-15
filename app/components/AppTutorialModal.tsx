import React, { useRef, useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ScrollView,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

interface AppTutorialModalProps {
  visible: boolean;
  onClose: () => void;
}

interface TutorialSlide {
  id: string;
  badge: string;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  tips: string[];
}

const SLIDES: TutorialSlide[] = [
  {
    id: 'expenses',
    badge: 'QUICK LOGGING',
    title: 'Add Expenses in Seconds',
    description:
      'Tap New Expense at the bottom to log spending with amount, payment method, category, and optional notes.',
    icon: 'flash-outline',
    accent: '#0ac7b8',
    tips: [
      'Long-press & drag categories to reorder',
      'Tap the info icon to rename or delete',
      'Works offline and syncs automatically',
    ],
  },
  {
    id: 'budget',
    badge: 'SMART BUDGETING',
    title: 'Stay on Top of Your Budget',
    description:
      'Track today’s spending, set your monthly budget, and see your projected remaining balance including upcoming bills.',
    icon: 'wallet-outline',
    accent: '#FEAE65',
    tips: [
      'Tap any category card to edit or delete entries',
      'Switch dates anytime with the calendar picker',
      'Projected balance warns before you overspend',
    ],
  },
  {
    id: 'insights',
    badge: 'MODERN INSIGHTS',
    title: 'Understand Where Money Goes',
    description:
      'Swipe left to Insights for a clean Donut Category Breakdown, interactive Spending Dynamics bars, and AI summaries.',
    icon: 'pie-chart-outline',
    accent: '#8B7CFF',
    tips: [
      'View by Day, Week, Month, Year, or Custom range',
      'Tap any Spending Dynamics bar to inspect',
      'Tap the Sparkles button for AI Insights',
    ],
  },
  {
    id: 'automation',
    badge: 'SET & FORGET',
    title: 'Automate Recurring Bills',
    description:
      'Open Account → Automation to schedule rent, subscriptions, or EMIs daily, weekly, monthly, or yearly.',
    icon: 'repeat-outline',
    accent: '#64C2A6',
    tips: [
      'Recurring expenses auto-log when due',
      'Pause or resume any rule anytime',
      'Upcoming bills factor into your budget',
    ],
  },
  {
    id: 'tools',
    badge: 'POWER FEATURES',
    title: 'Lent, Borrowed & Tools',
    description:
      'Swipe right to track money lent or borrowed, and visit Account → Advanced Tools to organize your data.',
    icon: 'construct-outline',
    accent: '#FF66D4',
    tips: [
      'Club or merge multiple categories into one',
      'Move expenses & clean up unused categories',
      'Scan and remove duplicate entries',
    ],
  },
];

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const AppTutorialModal: React.FC<AppTutorialModalProps> = ({ visible, onClose }) => {
  const scrollRef = useRef<ScrollView>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (visible) {
      setActiveIndex(0);
      setTimeout(() => {
        scrollRef.current?.scrollTo({ x: 0, animated: false });
      }, 0);
    }
  }, [visible]);

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    if (idx >= 0 && idx < SLIDES.length) {
      setActiveIndex(idx);
    }
  };

  const goToIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, idx));
    scrollRef.current?.scrollTo({ x: clamped * SCREEN_WIDTH, animated: true });
    setActiveIndex(clamped);
  };

  const isLast = activeIndex === SLIDES.length - 1;
  const currentAccent = SLIDES[activeIndex]?.accent || '#0ac7b8';

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <View style={styles.stepPill}>
            <Text style={styles.stepText}>
              {activeIndex + 1} / {SLIDES.length}
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.skipBtn} hitSlop={10}>
            <Text style={styles.skipText}>Skip</Text>
            <Ionicons name="close" size={16} color="#A7A2C2" />
          </TouchableOpacity>
        </View>

        {/* Swipeable Slides */}
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleScrollEnd}
          scrollEventThrottle={16}
          style={styles.pager}
        >
          {SLIDES.map((slide) => (
            <View key={slide.id} style={[styles.slide, { width: SCREEN_WIDTH }]}>
              {/* Icon Hero */}
              <View
                style={[
                  styles.iconOuterRing,
                  { backgroundColor: slide.accent + '18', borderColor: slide.accent + '45' },
                ]}
              >
                <View style={[styles.iconInnerCircle, { backgroundColor: slide.accent + '28' }]}>
                  <Ionicons name={slide.icon} size={46} color={slide.accent} />
                </View>
              </View>

              {/* Badge & Copy */}
              <View style={[styles.badgePill, { backgroundColor: slide.accent + '20' }]}>
                <Text style={[styles.badgeText, { color: slide.accent }]}>{slide.badge}</Text>
              </View>

              <Text style={styles.title}>{slide.title}</Text>
              <Text style={styles.description}>{slide.description}</Text>

              {/* Feature Tips Card */}
              <View style={styles.tipsCard}>
                {slide.tips.map((tip, idx) => (
                  <View key={idx} style={styles.tipRow}>
                    <Ionicons name="checkmark-circle" size={18} color={slide.accent} />
                    <Text style={styles.tipText}>{tip}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>

        {/* Bottom Navigation */}
        <View style={styles.footer}>
          {/* Pagination Dots */}
          <View style={styles.dotsRow}>
            {SLIDES.map((slide, idx) => {
              const active = idx === activeIndex;
              return (
                <TouchableOpacity key={slide.id} onPress={() => goToIndex(idx)} hitSlop={6}>
                  <View
                    style={[
                      styles.dot,
                      active
                        ? { width: 24, backgroundColor: currentAccent }
                        : { width: 8, backgroundColor: '#3A3256' },
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Action Buttons */}
          <View style={styles.actionsRow}>
            {activeIndex > 0 ? (
              <TouchableOpacity
                style={styles.backBtn}
                onPress={() => goToIndex(activeIndex - 1)}
              >
                <Ionicons name="arrow-back" size={18} color="#C8BFFF" />
                <Text style={styles.backBtnText}>Back</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.backPlaceholder} />
            )}

            <TouchableOpacity
              style={[styles.nextBtn, { backgroundColor: currentAccent }]}
              onPress={() => {
                if (isLast) {
                  onClose();
                } else {
                  goToIndex(activeIndex + 1);
                }
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.nextBtnText}>
                {isLast ? 'Get Started' : 'Next'}
              </Text>
              <Ionicons
                name={isLast ? 'checkmark' : 'arrow-forward'}
                size={18}
                color="#171223"
              />
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

export default AppTutorialModal;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#171223',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
  },
  stepPill: {
    backgroundColor: '#231D38',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  stepText: {
    color: '#A7A2C2',
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#231D38',
  },
  skipText: {
    color: '#C8BFFF',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  pager: {
    flex: 1,
  },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 26,
  },
  iconOuterRing: {
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  iconInnerCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    marginBottom: 12,
  },
  badgeText: {
    fontSize: 11,
    letterSpacing: 1.2,
    fontFamily: 'InterBold',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 25,
    fontFamily: 'InterBold',
    textAlign: 'center',
    marginBottom: 12,
  },
  description: {
    color: '#B5B0CE',
    fontSize: 15,
    fontFamily: 'InterRegular',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  tipsCard: {
    width: '100%',
    backgroundColor: '#211B33',
    borderRadius: 16,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: '#2E2647',
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tipText: {
    color: '#E6E2F8',
    fontSize: 13.5,
    fontFamily: 'InterSemiBold',
    flex: 1,
    lineHeight: 19,
  },
  footer: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    paddingTop: 12,
    gap: 18,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#231D38',
  },
  backBtnText: {
    color: '#C8BFFF',
    fontSize: 15,
    fontFamily: 'InterSemiBold',
  },
  backPlaceholder: {
    width: 80,
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 26,
    paddingVertical: 14,
    borderRadius: 14,
    flex: 1,
    maxWidth: 200,
  },
  nextBtnText: {
    color: '#171223',
    fontSize: 15,
    fontFamily: 'InterBold',
  },
});
