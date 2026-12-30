import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  PressableProps,
  StyleProp,
  View,
  ViewStyle,
} from 'react-native';

interface AnimatedPressableProps extends PressableProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
}

/**
 * Tactile pressable with crisp native-driver spring feedback.
 */
export const AnimatedPressable: React.FC<AnimatedPressableProps> = ({
  children,
  style,
  scaleTo = 0.965,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}) => {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = (e: any) => {
    Animated.spring(scale, {
      toValue: scaleTo,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
    onPressIn?.(e);
  };

  const handlePressOut = (e: any) => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 30,
      bounciness: 8,
    }).start();
    onPressOut?.(e);
  };

  return (
    <Pressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      {...rest}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

interface AnimatedEntranceProps {
  children: React.ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
  delayMs?: number;
  offsetY?: number;
}

/**
 * Smooth, lightweight fade + lift entrance animation (native driver).
 */
export const AnimatedEntrance: React.FC<AnimatedEntranceProps> = ({
  children,
  index = 0,
  style,
  delayMs = 28,
  offsetY = 10,
}) => {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const delay = Math.min(index, 8) * delayMs;
    Animated.timing(progress, {
      toValue: 1,
      duration: 240,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [delayMs, index, progress]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [offsetY, 0],
  });

  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
};

interface AnimatedValuePulseProps {
  valueKey: string | number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Subtle pop/settle animation when a displayed currency figure changes.
 */
export const AnimatedValuePulse: React.FC<AnimatedValuePulseProps> = ({
  valueKey,
  children,
  style,
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  const isFirst = useRef(true);

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    scale.setValue(0.96);
    Animated.spring(scale, {
      toValue: 1,
      speed: 24,
      bounciness: 8,
      useNativeDriver: true,
    }).start();
  }, [scale, valueKey]);

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      {children}
    </Animated.View>
  );
};

interface AnimatedProgressBarProps {
  percent: number;
  color: string;
  trackColor: string;
  height?: number;
  upcomingPercent?: number;
  upcomingColor?: string;
  dividerColor?: string;
}

/**
 * Smooth progress bar using native-driver scaleX when possible,
 * and clamped layout widths for stacked upcoming commitments.
 */
export const AnimatedProgressBar: React.FC<AnimatedProgressBarProps> = ({
  percent,
  color,
  trackColor,
  height = 5,
  upcomingPercent = 0,
  upcomingColor,
  dividerColor,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const clampedUpcoming = Math.max(0, Math.min(100 - clamped, upcomingPercent));
  const animWidth = useRef(new Animated.Value(clamped)).current;
  const animUpcoming = useRef(new Animated.Value(clampedUpcoming)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(animWidth, {
        toValue: clamped,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(animUpcoming, {
        toValue: clampedUpcoming,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();
  }, [animUpcoming, animWidth, clamped, clampedUpcoming]);

  const widthInterpolate = animWidth.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const upcomingInterpolate = animUpcoming.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      style={{
        height,
        backgroundColor: trackColor,
        borderRadius: 999,
        width: '100%',
        overflow: 'hidden',
        flexDirection: 'row',
      }}
    >
      <Animated.View
        style={{
          height,
          width: widthInterpolate,
          backgroundColor: color,
          borderRadius: 999,
        }}
      />
      {clampedUpcoming > 0 && upcomingColor && (
        <Animated.View
          style={{
            height,
            width: upcomingInterpolate,
            backgroundColor: upcomingColor,
            borderLeftWidth: 1,
            borderLeftColor: dividerColor ?? trackColor,
          }}
        />
      )}
    </View>
  );
};
