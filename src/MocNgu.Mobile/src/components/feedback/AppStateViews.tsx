import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { HitSlop, Zen, ZenRadius, ZenSpace } from '../../theme';

const NATIVE_DRIVER = Platform.OS !== 'web';

// ─────────────────────────────────────────────────────────────
// Skeleton loader (pulsing placeholder blocks, native driver)
// ─────────────────────────────────────────────────────────────
export interface AppSkeletonLoaderProps {
  /** Number of placeholder rows (default 3) */
  rows?: number;
  /** Show a big card block on top (default true) */
  showHero?: boolean;
  /** Optional caption under the blocks, e.g. "Đang tải bài học…" */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

export function AppSkeletonLoader({
  rows = 3,
  showHero = true,
  label,
  style,
}: AppSkeletonLoaderProps) {
  const [pulse] = useState(() => new Animated.Value(0.55));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 650,
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.timing(pulse, {
          toValue: 0.55,
          duration: 650,
          useNativeDriver: NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View
      style={[styles.skeletonWrap, style]}
      accessibilityRole="progressbar"
      accessibilityLabel={label || 'Đang tải'}
    >
      <Animated.View style={{ opacity: pulse }}>
        {showHero && <View style={styles.skeletonHero} />}
        {Array.from({ length: Math.max(0, rows) }).map((_, i) => (
          <View
            key={i}
            style={[styles.skeletonRow, { width: i % 2 === 0 ? '100%' : '72%' }]}
          />
        ))}
      </Animated.View>
      {!!label && <Text style={styles.skeletonLabel}>{label}</Text>}
    </View>
  );
}

/** Small inline spinner for buttons / partial areas */
export function AppInlineLoader({
  label,
  style,
}: {
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.inlineLoader, style]}>
      <ActivityIndicator size="small" color={Zen.primary} />
      {!!label && <Text style={styles.inlineLoaderText}>{label}</Text>}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Empty state
// ─────────────────────────────────────────────────────────────
export interface AppEmptyStateProps {
  /** Emoji string or a React node (e.g. <BookOpenIcon/>) */
  icon?: React.ReactNode;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function AppEmptyState({
  icon = '🌱',
  title,
  message,
  actionLabel,
  onAction,
  style,
}: AppEmptyStateProps) {
  return (
    <View style={[styles.stateWrap, style]}>
      <View style={styles.iconCircle}>
        {typeof icon === 'string' ? (
          <Text style={styles.iconEmoji}>{icon}</Text>
        ) : (
          icon
        )}
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      {!!message && <Text style={styles.stateMessage}>{message}</Text>}
      {!!actionLabel && !!onAction && (
        <TouchableOpacity
          style={styles.primaryBtn}
          activeOpacity={0.85}
          onPress={onAction}
          accessibilityRole="button"
        >
          <Text style={styles.primaryBtnText}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Error state (1 message + Retry + optional offline link)
// ─────────────────────────────────────────────────────────────
export interface AppErrorStateProps {
  title?: string;
  message?: string;
  onRetry: () => void;
  retryLabel?: string;
  /** If provided, shows a light text link "Học tiếp ngoại tuyến" */
  onOffline?: () => void;
  offlineLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function AppErrorState({
  title = 'Tạm mất kết nối mạng',
  message = 'Kiểm tra mạng rồi thử lại nhé.',
  onRetry,
  retryLabel = '↻ Thử lại',
  onOffline,
  offlineLabel = 'Học tiếp ngoại tuyến',
  style,
}: AppErrorStateProps) {
  return (
    <View style={[styles.stateWrap, style]} accessibilityRole="alert">
      <View style={[styles.iconCircle, { backgroundColor: Zen.dangerSoft }]}>
        <Text style={styles.iconEmoji}>⚠️</Text>
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      {!!message && <Text style={styles.stateMessage}>{message}</Text>}
      <TouchableOpacity
        style={styles.primaryBtn}
        activeOpacity={0.85}
        onPress={onRetry}
        accessibilityRole="button"
      >
        <Text style={styles.primaryBtnText}>{retryLabel}</Text>
      </TouchableOpacity>
      {!!onOffline && (
        <TouchableOpacity
          onPress={onOffline}
          hitSlop={HitSlop.md}
          style={styles.linkBtn}
          accessibilityRole="button"
        >
          <Text style={styles.linkText}>{offlineLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Success toast (absolute, auto-hide, native driver)
// ─────────────────────────────────────────────────────────────
export type ToastTone = 'success' | 'info' | 'error';

export interface AppSuccessToastProps {
  visible: boolean;
  message: string;
  tone?: ToastTone;
  /** ms before onHide is called (default 1800) */
  duration?: number;
  onHide?: () => void;
  /** distance from bottom of parent (default 24) */
  bottomOffset?: number;
}

export function AppSuccessToast({
  visible,
  message,
  tone = 'success',
  duration = 1800,
  onHide,
  bottomOffset = 24,
}: AppSuccessToastProps) {
  const [anim] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  const onHideRef = useRef(onHide);
  React.useLayoutEffect(() => { onHideRef.current = onHide; });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (visible) {
      Animated.timing(anim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: NATIVE_DRIVER,
      }).start();
      timer = setTimeout(() => onHideRef.current?.(), duration);
    } else {
      Animated.timing(anim, {
        toValue: 0,
        duration: 160,
        useNativeDriver: NATIVE_DRIVER,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [visible, duration, anim, message]);

  if (!mounted) return null;

  const bg =
    tone === 'error' ? Zen.danger : tone === 'info' ? Zen.ink : Zen.primary;
  const glyph = tone === 'error' ? '✕' : tone === 'info' ? 'ℹ' : '✓';

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        {
          bottom: bottomOffset,
          backgroundColor: bg,
          opacity: anim,
          transform: [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [16, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Text style={styles.toastGlyph}>{glyph}</Text>
      <Text style={styles.toastText} numberOfLines={2}>
        {message}
      </Text>
    </Animated.View>
  );
}

/**
 * Hook wrapper: const { showToast, toastElement } = useSuccessToast();
 * showToast('Đã lưu vào Sổ tay'); ... render {toastElement} at the end of the screen root.
 */
export function useSuccessToast(options?: {
  duration?: number;
  bottomOffset?: number;
}) {
  const [state, setState] = useState<{
    visible: boolean;
    message: string;
    tone: ToastTone;
    key: number;
  }>({ visible: false, message: '', tone: 'success', key: 0 });

  const showToast = useCallback((message: string, tone: ToastTone = 'success') => {
    setState((prev) => ({ visible: true, message, tone, key: prev.key + 1 }));
  }, []);

  const hideToast = useCallback(() => {
    setState((prev) => ({ ...prev, visible: false }));
  }, []);

  const toastElement = (
    <AppSuccessToast
      key={state.key}
      visible={state.visible}
      message={state.message}
      tone={state.tone}
      duration={options?.duration}
      bottomOffset={options?.bottomOffset}
      onHide={hideToast}
    />
  );

  return { showToast, hideToast, toastElement };
}

const styles = StyleSheet.create({
  skeletonWrap: {
    padding: ZenSpace.lg,
    gap: ZenSpace.md,
  },
  skeletonHero: {
    height: 168,
    borderRadius: ZenRadius.xl,
    backgroundColor: Zen.primarySoft,
    marginBottom: ZenSpace.md,
  },
  skeletonRow: {
    height: 16,
    borderRadius: ZenRadius.xs,
    backgroundColor: Zen.border,
    marginBottom: ZenSpace.md,
  },
  skeletonLabel: {
    fontSize: 13,
    color: Zen.inkSubtle,
    textAlign: 'center',
    fontWeight: '600',
  },
  inlineLoader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ZenSpace.sm,
    paddingVertical: ZenSpace.md,
  },
  inlineLoaderText: {
    fontSize: 13,
    color: Zen.inkMuted,
    fontWeight: '600',
  },
  stateWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: ZenSpace.xxl,
    paddingVertical: ZenSpace.xxxl,
    gap: ZenSpace.sm,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Zen.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: ZenSpace.sm,
  },
  iconEmoji: {
    fontSize: 28,
  },
  stateTitle: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '800',
    color: Zen.ink,
    textAlign: 'center',
  },
  stateMessage: {
    fontSize: 14,
    lineHeight: 21,
    color: Zen.inkMuted,
    textAlign: 'center',
    maxWidth: 300,
  },
  primaryBtn: {
    marginTop: ZenSpace.md,
    minHeight: 48,
    minWidth: 160,
    paddingHorizontal: ZenSpace.xl,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: Zen.onPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  linkBtn: {
    marginTop: ZenSpace.xs,
    minHeight: 32,
    justifyContent: 'center',
  },
  linkText: {
    color: Zen.primary,
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  toast: {
    position: 'absolute',
    left: ZenSpace.lg,
    right: ZenSpace.lg,
    minHeight: 48,
    borderRadius: ZenRadius.md,
    paddingHorizontal: ZenSpace.lg,
    paddingVertical: ZenSpace.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ZenSpace.sm,
    zIndex: 999,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  toastGlyph: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  toastText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
});
