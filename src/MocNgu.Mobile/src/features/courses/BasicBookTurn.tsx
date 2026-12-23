import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, ScrollView, View, type ViewStyle } from 'react-native';
import { isHorizontalDrag, shouldTurnPage } from './basicCourseBook';
import { courseMotion, styles } from './basicCourseStyles';
import { nativeMotion } from './BasicCourseUi';

type Direction = -1 | 1;
type Turn = { direction: Direction; to: number; startedAt: number };
const turnDirection = (dx: number): Direction => dx < 0 ? 1 : -1;
const swipeStyle = Platform.OS === 'web' ? { touchAction: 'pan-y pinch-zoom' } as ViewStyle : undefined;
const lighterTurn = Platform.OS === 'web' && typeof navigator !== 'undefined' &&
  (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 2 ||
    ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? Infinity) <= 2);
const perspective = 1200;
const foldAngle = 85;
const foldTravel = 0.46;
const slideTravel = 0.28;

function webFrame(progress: number, direction: Direction, width: number): Keyframe {
  const shift = -direction * width * progress * (lighterTurn ? slideTravel : foldTravel);
  return lighterTurn ? { opacity: 1 - progress, transform: `translateX(${shift}px)` } : {
    opacity: Math.min(1, (1 - progress) / 0.24),
    transform: `perspective(${perspective}px) translateX(${shift}px) rotateY(${-direction * foldAngle * progress}deg)`,
  };
}

export function useBookTurn({ page, motion, active, canTurn, beforeTurn, onLeave, onCommit }: {
  page: number;
  motion: boolean;
  active: boolean;
  canTurn: (to: number) => boolean;
  beforeTurn: (to: number) => boolean | Promise<boolean>;
  onLeave: () => void;
  onCommit: (to: number) => void;
}) {
  const id = useId();
  const [turn, setTurn] = useState<Turn | null>(null);
  const [width, setWidth] = useState(0);
  const [value] = useState(() => new Animated.Value(0));
  const current = useRef<Turn | null>(null);
  const phase = useRef<'idle' | 'drag' | 'settling'>('idle');
  const animation = useRef<{ stop(): void } | null>(null);
  const generation = useRef(0);
  const config = useRef({ page, motion, active, canTurn, beforeTurn, onLeave, onCommit, width });
  useLayoutEffect(() => { config.current = { page, motion, active, canTurn, beforeTurn, onLeave, onCommit, width }; });

  const stopTurn = useCallback(() => {
    generation.current++;
    animation.current?.stop();
    animation.current = null;
  }, []);

  const reset = useCallback(() => {
    stopTurn();
    phase.current = 'idle';
    current.current = null;
    setTurn(null);
  }, [stopTurn]);

  useLayoutEffect(() => stopTurn, [stopTurn]);

  useEffect(() => {
    if (active && motion) return;
    const frame = requestAnimationFrame(() => {
      if (!active) reset();
      else if (current.current?.startedAt) {
        config.current.onCommit(current.current.to);
        reset();
      } else setTurn(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, motion, reset]);

  const animate = useCallback((from: number, toValue: number, duration: number, end: () => void) => {
    const { page: index, width: leafWidth } = config.current;
    const direction = current.current?.direction ?? 1;
    const leaf = Platform.OS === 'web' ? document.getElementById(id + '-paper-' + index) : null;
    if (leaf?.animate) {
      const options = { duration, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)', fill: 'both' } as const;
      const frames = [webFrame(from, direction, leafWidth), webFrame(toValue, direction, leafWidth)];
      const edge = (0.76 - from) / (toValue - from);
      if (!lighterTurn && edge > 0 && edge < 1) frames.splice(1, 0, { ...webFrame(0.76, direction, leafWidth), offset: edge });
      const motion = leaf.animate(frames, options);
      const shade = document.getElementById(id + '-shade')?.animate(
        [{ opacity: from * 0.38 }, { opacity: toValue * 0.38 }], options,
      );
      motion.onfinish = end;
      animation.current = { stop: () => { motion.cancel(); shade?.cancel(); } };
      return;
    }

    const motion = Animated.timing(value, {
      toValue, duration, easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeMotion, isInteraction: false,
    });
    animation.current = motion;
    motion.start(({ finished }) => { if (finished) end(); });
  }, [id, value]);

  const prepare = useCallback((direction: Direction) => {
    const { page: index, active: enabled, canTurn: allowed } = config.current;
    if (!enabled || !allowed(index + direction)) return null;
    return { direction, to: index + direction, startedAt: 0 };
  }, []);

  const startDrag = useCallback((dx: number) => {
    if (phase.current !== 'idle') return false;
    const next = prepare(turnDirection(dx));
    if (!next) return false;
    phase.current = 'drag';
    current.current = next;
    value.setValue(0);
    if (config.current.motion) setTurn(next);
    return true;
  }, [prepare, value]);

  const drag = useCallback((dx: number) => {
    const next = current.current;
    if (phase.current !== 'drag' || !next || !config.current.motion) return;
    const fraction = Math.min(1, Math.max(0, -dx * next.direction / Math.max(1, config.current.width)));
    value.setValue(fraction);
  }, [value]);

  const finish = useCallback(async (direction: Direction, dx?: number, velocity = 0) => {
    const dragged = dx !== undefined;
    if (phase.current !== (dragged ? 'drag' : 'idle')) return;
    const next = dragged ? current.current : prepare(direction);
    if (!next) return;
    const { width: leafWidth, beforeTurn: approve } = config.current;
    const distance = dragged ? -dx * next.direction : 0;
    const start = dragged ? Math.min(1, Math.max(0, distance / Math.max(1, leafWidth))) : 0;
    phase.current = 'settling';
    const request = ++generation.current;
    const accepted = !dragged || shouldTurnPage(distance, -velocity * next.direction, leafWidth);
    const cancel = () => {
      if (config.current.motion && dragged) {
        value.stopAnimation(progress => {
          if (request === generation.current) animate(progress, 0, courseMotion.return, reset);
        });
      }
      else reset();
    };
    if (!accepted) {
      cancel();
      return;
    }
    const approval = approve(next.to);
    if (!(typeof approval === 'boolean' ? approval : await approval)) {
      if (request === generation.current) cancel();
      return;
    }
    if (request !== generation.current) return;
    const commit = () => {
      config.current.onCommit(next.to);
      reset();
    };
    config.current.onLeave();
    if (!config.current.motion) {
      commit();
      return;
    }
    value.setValue(start);
    const moving = { ...next, startedAt: request };
    current.current = moving;
    setTurn(moving);
  }, [animate, prepare, reset, value]);

  // Start after React mounts both surfaces so the underlying leaf is ready on the first frame.
  useLayoutEffect(() => {
    if (!turn?.startedAt || !motion) return;
    const duration = lighterTurn ? courseMotion.slide : courseMotion.turn;
    value.stopAnimation(progress => {
      if (turn.startedAt !== generation.current) return;
      animate(progress, 1, duration, () => {
        config.current.onCommit(turn.to);
        reset();
      });
    });
  }, [animate, motion, reset, turn, value]);

  const release = useCallback((dx: number, velocity: number) => {
    void finish(turnDirection(dx), dx, velocity);
  }, [finish]);
  const cancelDrag = useCallback(() => release(0, 0), [release]);

  const [pan, setPan] = useState<ReturnType<typeof PanResponder.create> | null>(null);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const responder = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        gesture.numberActiveTouches === 1 && isHorizontalDrag(gesture.dx, gesture.dy) && startDrag(gesture.dx),
      onPanResponderMove: (_, gesture) => drag(gesture.dx),
      onPanResponderRelease: (_, gesture) => release(gesture.dx, gesture.vx),
      onPanResponderTerminate: cancelDrag,
      onPanResponderReject: cancelDrag,
    });
    const mount = requestAnimationFrame(() => setPan(responder));
    return () => cancelAnimationFrame(mount);
  }, [cancelDrag, drag, release, startDrag]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !active) return;
    const node = document.getElementById(id);
    if (!node) return;
    let contact: { id: number; x: number; y: number; previousX: number; time: number; vx: number; dragging: boolean } | null = null;
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.pointerType === 'mouse' || phase.current !== 'idle') return;
      contact = { id: e.pointerId, x: e.clientX, y: e.clientY, previousX: e.clientX, time: e.timeStamp, vx: 0, dragging: false };
    };
    const move = (e: PointerEvent) => {
      if (!contact || contact.id !== e.pointerId) return;
      const dx = e.clientX - contact.x;
      const dy = e.clientY - contact.y;
      if (!contact.dragging) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
          contact = null;
          return;
        }
        if (!isHorizontalDrag(dx, dy) || !startDrag(dx)) return;
        contact.dragging = true;
        node.setPointerCapture(e.pointerId);
      }
      if (e.timeStamp > contact.time) contact.vx = (e.clientX - contact.previousX) / (e.timeStamp - contact.time);
      contact.previousX = e.clientX;
      contact.time = e.timeStamp;
      drag(dx);
    };
    const up = (e: PointerEvent) => {
      if (!contact || contact.id !== e.pointerId) return;
      if (contact.dragging) release(e.clientX - contact.x, e.timeStamp - contact.time < 100 ? contact.vx : 0);
      contact = null;
    };
    const cancel = () => {
      if (contact?.dragging) cancelDrag();
      contact = null;
    };
    const lostCapture = (e: PointerEvent) => {
      // Touch starts with implicit capture on the pressed child. Transferring it
      // to the book bubbles a loss from that child while the drag is still active.
      if (e.target === node && contact?.id === e.pointerId) cancel();
    };
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', cancel);
    node.addEventListener('lostpointercapture', lostCapture);
    return () => {
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', cancel);
      node.removeEventListener('lostpointercapture', lostCapture);
    };
  }, [active, cancelDrag, drag, id, release, startDrag]);

  return {
    id, width, setWidth, turn, value, pan,
    busy: () => phase.current !== 'idle',
    move: (direction: Direction) => void finish(direction),
  };
}

export function BookSurface({ book, page, preview, wide, render }: {
  book: ReturnType<typeof useBookTurn>;
  page: number;
  preview?: number;
  wide: boolean;
  render: (index: number, interactive: boolean) => React.ReactNode;
}) {
  const { turn, value, width } = book;
  const direction = turn?.direction ?? 1;
  const turning = lighterTurn ? {
    opacity: value.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [0, -direction * width * slideTravel] }) }],
  } : {
    opacity: value.interpolate({ inputRange: [0, 0.76, 1], outputRange: [1, 1, 0] }),
    transform: [
      { perspective },
      { translateX: value.interpolate({ inputRange: [0, 1], outputRange: [0, -direction * width * foldTravel] }) },
      { rotateY: value.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${-direction * foldAngle}deg`] }) },
    ],
  };
  const target = turn?.to ?? preview;
  const indices = target === undefined ? [page] : [target, page].sort((a, b) => a - b);
  return (
    <View nativeID={book.id} style={[styles.bookFrame, swipeStyle]} {...book.pan?.panHandlers}
      onLayout={event => book.setWidth(event.nativeEvent.layout.width)}>
      <View style={styles.bookStack} pointerEvents="none" />
      <View style={styles.bookViewport}>
        {indices.map(index => {
          const current = index === page;
          const interactive = current && !turn;
          return (
            <Animated.View key={index} nativeID={book.id + '-paper-' + index} pointerEvents={interactive ? 'auto' : 'none'}
              aria-hidden={!current} importantForAccessibility={current ? 'auto' : 'no-hide-descendants'}
              style={[styles.leaf, { zIndex: current ? 2 : 1 }, current && turn && turning]}>
              <View pointerEvents="none" style={styles.spine} />
              <ScrollView style={styles.scroll} scrollEnabled={interactive} showsVerticalScrollIndicator={wide}
                contentContainerStyle={[styles.leafContent, wide && styles.leafContentWide]}>
                {render(index, interactive)}
              </ScrollView>
              {current && turn && !lighterTurn && (
                <Animated.View nativeID={book.id + '-shade'} pointerEvents="none" style={[styles.leafShade, {
                  opacity: value.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0.16, 0.38] }),
                }]} />
              )}
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}
