import React, { useEffect, useLayoutEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { ArrowRightIcon, BackArrowIcon } from '../../components/Icons';
import { Zen } from '../../theme';
import { courseMotion, styles } from './basicCourseStyles';

export const nativeMotion = Platform.OS !== 'web';
export const courseLandscape = require('../../../assets/home-landscape.jpg');

export function useCourseMotion() {
  const [motion, setMotion] = useState(() => Platform.OS === 'web' && typeof matchMedia === 'function' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof matchMedia !== 'function') return;
      const query = matchMedia('(prefers-reduced-motion: reduce)');
      const change = () => setMotion(!query.matches);
      change();
      query.addEventListener('change', change);
      return () => query.removeEventListener('change', change);
    }

    let mounted = true;
    let receivedChange = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
      receivedChange = true;
      setMotion(!reduced);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (mounted && !receivedChange) setMotion(!reduced);
    }).catch(() => {});
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return motion;
}

export function CourseReveal({ children, motion, chapter = false, style }: {
  children: React.ReactNode; motion: boolean; chapter?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const [value] = useState(() => new Animated.Value(1));
  useLayoutEffect(() => {
    value.setValue(motion ? 0 : 1);
    if (!motion) return;
    const animation = Animated.timing(value, {
      toValue: 1, duration: chapter ? courseMotion.chapter : courseMotion.reveal,
      easing: Easing.out(Easing.cubic), useNativeDriver: nativeMotion, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [chapter, motion, value]);

  return (
    <Animated.View style={[style, motion && {
      opacity: value.interpolate({ inputRange: [0, 1], outputRange: [chapter ? 0.38 : 0.65, 1] }),
      transform: chapter ? [
        { perspective: 1100 },
        { rotateY: value.interpolate({ inputRange: [0, 1], outputRange: ['-19deg', '0deg'] }) },
        { translateX: value.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
      ] : [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }],
    }]}>{children}</Animated.View>
  );
}

export function CourseProgressBar({ label, value, max, motion }: {
  label: string; value: number; max: number; motion: boolean;
}) {
  const [fraction] = useState(() => new Animated.Value(value / max));
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!motion) {
      fraction.setValue(value / max);
      return;
    }
    const animation = Animated.timing(fraction, {
      toValue: value / max, duration: courseMotion.reveal, easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeMotion, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [fraction, max, motion, value]);

  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label}
      aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}
      accessibilityValue={{ min: 0, max, now: value }} style={styles.progressTrack}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <Animated.View style={[styles.progressFill, {
        opacity: width > 0 ? 1 : 0,
        transform: [{ translateX: fraction.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }],
      }]} />
    </View>
  );
}

export function CourseButton({ label, onPress, primary, disabled, arrow, style }: {
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean;
  arrow?: 'back' | 'forward'; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, primary ? styles.primary : styles.secondary, style,
        pressed && (primary ? styles.primaryPressed : styles.pressed), disabled && styles.disabled]}>
      {arrow === 'back' && <BackArrowIcon size={17} color={disabled ? Zen.inkMuted : Zen.primary} />}
      <Text style={[styles.buttonLabel, primary ? styles.primaryLabel : styles.secondaryLabel, disabled && styles.disabledLabel]}>{label}</Text>
      {arrow === 'forward' && <ArrowRightIcon size={17} color={disabled ? Zen.inkMuted : primary ? Zen.onPrimary : Zen.primary} />}
    </Pressable>
  );
}

export function CourseBack({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
      <BackArrowIcon size={20} color={Zen.primary} />
    </Pressable>
  );
}
