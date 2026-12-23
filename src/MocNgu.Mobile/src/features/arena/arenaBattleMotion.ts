import { Animated, Easing, Platform } from 'react-native';

export type ArenaTurnPhase = 'entering' | 'answering' | 'reviewing' | 'hiding' | 'attacking';

export const ENERGY_CAST_CHARGE_PORTION = 0.32;
export const RANKED_ANSWER_REVEAL_MS = 500;

export function getAttackTiming(energyCast: boolean, ultimate: boolean) {
  if (ultimate) {
    return {
      windup: energyCast ? 0 : 160,
      travel: energyCast ? 1810 : 380,
      impact: energyCast ? 930 : 530,
      hold: energyCast ? 360 : 430,
      stillWindup: energyCast ? 330 : 150,
      stillHold: 1440,
    };
  }
  return {
    windup: energyCast ? 0 : 120,
    travel: energyCast ? 460 : 300,
    impact: energyCast ? 390 : 360,
    hold: 50,
    stillWindup: 100,
    stillHold: 650,
  };
}

type AttackTiming = ReturnType<typeof getAttackTiming>;

function move(
  value: Animated.Value,
  toValue: number,
  duration: number,
  easing = Easing.out(Easing.cubic),
  delay = 0
) {
  return Animated.timing(value, {
    toValue,
    duration,
    easing,
    delay,
    useNativeDriver: Platform.OS !== 'web',
  });
}

export function animateQuestion(
  progress: Animated.Value,
  visible: boolean,
  reducedMotion: boolean,
  delay = 0
) {
  return move(
    progress,
    visible ? 1 : 0,
    reducedMotion ? 0 : visible ? 260 : 210,
    undefined,
    delay
  );
}

export function lunge(
  attacker: Animated.Value,
  reducedMotion: boolean,
  timing: AttackTiming
) {
  if (reducedMotion) {
    return Animated.sequence([
      move(attacker, 0, 0),
      Animated.delay(timing.stillWindup),
    ]);
  }
  return timing.windup === 0
    ? move(attacker, 1, timing.travel, Easing.linear)
    : Animated.sequence([
        move(attacker, -0.16, timing.windup, Easing.inOut(Easing.quad)),
        move(attacker, 1, timing.travel),
      ]);
}

export function recoverFromAttack(
  attacker: Animated.Value,
  defender: Animated.Value,
  impact: Animated.Value,
  reducedMotion: boolean,
  timing: AttackTiming
) {
  impact.setValue(1);
  return Animated.sequence([
    Animated.parallel([
      move(attacker, 0, reducedMotion ? 0 : 300),
      Animated.sequence([
        move(defender, reducedMotion ? 0 : -0.24, reducedMotion ? 0 : 105),
        move(defender, 0, reducedMotion ? 0 : 235),
      ]),
      move(impact, 0, reducedMotion ? 0 : timing.impact, Easing.linear),
    ]),
    Animated.delay(reducedMotion ? timing.stillHold : timing.hold),
  ]);
}
