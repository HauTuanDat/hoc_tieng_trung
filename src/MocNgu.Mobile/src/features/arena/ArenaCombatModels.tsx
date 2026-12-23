/* eslint-disable react/no-unknown-property -- React Three Fiber scene properties. */
import React, { Component, Suspense, useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import type { Group } from 'three';
import { ArenaCompanionModel } from './ArenaCompanionModels';
import { ArenaMagicLight } from './ArenaMagicLight';
import { Canvas, useFrame } from './ArenaModelCanvas';
import { ENERGY_CAST_CHARGE_PORTION } from './arenaBattleMotion';

export interface BattleModelPose {
  id: 'Bong' | 'ForestStag';
  feet: { x: number; y: number };
  size: number;
  player: boolean;
  motion: Animated.Value;
  lungeDistance: number;
  lungeRise: number;
}

interface EnergyCast {
  id: 'Bong' | 'ForestStag';
  feet: { x: number; y: number };
  origin: { x: number; y: number };
  target: { x: number; y: number };
  motion: Animated.Value;
  impact: Animated.Value;
  hit: boolean;
  reducedMotion: boolean;
}

interface ArenaCombatModelsProps {
  viewportHeight: number;
  fighters: BattleModelPose[];
  idleBob: Animated.Value;
  cast?: EnergyCast;
  onAvailability: (ready: boolean) => void;
}

function useMotionValue(animated: Animated.Value) {
  const value = useRef(0);
  useEffect(() => {
    const listener = animated.addListener(({ value: next }) => {
      value.current = next;
    });
    return () => animated.removeListener(listener);
  }, [animated]);
  return value;
}

function Fighter({ pose, idleBob }: {
  pose: BattleModelPose;
  idleBob: Animated.Value;
}) {
  const model = useRef<Group>(null);
  const motion = useMotionValue(pose.motion);
  const bob = useMotionValue(idleBob);
  const facing = pose.player ? 1 : -1;
  const artworkDirection = pose.id === 'Bong' ? 1 : -1;

  useFrame(({ size }) => {
    if (!model.current) return;
    const travel = motion.current;
    const recoil = Math.min(0, travel);
    const charge = Math.sin(Math.PI * Math.min(1, Math.max(0, travel) / ENERGY_CAST_CHARGE_PORTION));
    model.current.position.set(
      pose.feet.x - size.width / 2
        + facing * (pose.lungeDistance * travel + pose.size * (0.72 * recoil - 0.065 * charge)),
      size.height / 2 - pose.feet.y + facing * pose.lungeRise * travel - bob.current
        + pose.size * (0.41 * recoil - 0.025 * charge),
      0
    );
    model.current.rotation.set(
      0.055,
      facing * (-0.14 + 0.29 * travel),
      facing * (recoil * -1.56 + 0.13 * charge - Math.sin(Math.max(0, travel) * Math.PI) * 0.12)
    );
  });

  const scale = pose.size * 0.38;
  return (
    <group ref={model} scale={[artworkDirection * facing * scale, scale, scale]}>
      <ArenaCompanionModel id={pose.id} />
    </group>
  );
}

const SPARKS = [0, 0.62, 1.2, 1.92, 2.65, 3.31, 3.95, 4.71, 5.4];
const PAW_TOES: [number, number, number, number][] = [
  [-0.48, 0.14, 0.20, 0.27],
  [-0.19, 0.44, 0.21, 0.29],
  [0.15, 0.48, 0.21, 0.28],
  [0.45, 0.24, 0.19, 0.25],
];

function Spell({ cast }: { cast: EnergyCast }) {
  const motion = useMotionValue(cast.motion);
  const impact = useMotionValue(cast.impact);
  const ring = useRef<Group>(null);
  const trail = useRef<Group>(null);
  const bolt = useRef<Group>(null);
  const burst = useRef<Group>(null);
  const dx = cast.target.x - cast.origin.x;
  const dy = cast.origin.y - cast.target.y;
  const distance = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const gold = cast.id === 'Bong';
  const color = gold ? '#FFAE19' : '#53F13B';
  const core = gold ? '#FFF8CB' : '#EDFFD2';

  useFrame(({ clock, size }) => {
    if (!ring.current || !trail.current || !bolt.current || !burst.current) return;
    const fromX = cast.origin.x - size.width / 2;
    const fromY = size.height / 2 - cast.origin.y;
    const boltSize = Math.max(24, Math.min(47, size.width * 0.094));
    const still = cast.reducedMotion;
    const turn = Math.max(0, Math.min(1, motion.current));
    const flight = still
      ? 0.68
      : Math.max(0, (turn - ENERGY_CAST_CHARGE_PORTION) / (1 - ENERGY_CAST_CHARGE_PORTION));
    const fading = cast.hit ? (still ? 0.80 : Math.max(0, impact.current)) : 0;
    const headX = fromX + dx * flight;
    const headY = fromY + dy * flight;
    const charge = still ? 1 : Math.min(1, turn / ENERGY_CAST_CHARGE_PORTION);
    const drift = still ? 0 : Math.sin(clock.elapsedTime * 12) * 0.10;

    ring.current.visible = still ? cast.hit : !cast.hit && turn > 0.02;
    ring.current.position.set(cast.feet.x - size.width / 2, size.height / 2 - cast.feet.y, 45);
    ring.current.scale.setScalar((0.56 + charge * 0.44) * boltSize);
    ring.current.rotation.z = still ? 0 : clock.elapsedTime * (gold ? 6 : -5);

    trail.current.visible = cast.hit ? fading > 0.05 : !still && flight > 0.02;
    const reach = cast.hit ? 1 : flight;
    trail.current.position.set(fromX + dx * reach * 0.5, fromY + dy * reach * 0.5, 86);
    trail.current.scale.set(distance * reach * 0.5, boltSize * (cast.hit ? fading + 0.2 : 0.9), 1);

    bolt.current.visible = still ? cast.hit : !cast.hit && flight > 0;
    bolt.current.position.set(headX, headY, 105);
    bolt.current.scale.setScalar(boltSize * (0.85 + drift));
    bolt.current.rotation.set(0, gold ? Math.sin(flight * 10) * 0.27 : 0, gold ? angle * 0.32 : angle);

    burst.current.visible = cast.hit && fading > 0.03;
    burst.current.position.set(fromX + dx, fromY + dy, 115);
    burst.current.scale.setScalar(boltSize * (1.65 - 0.45 * fading) * Math.sqrt(fading));
    burst.current.rotation.z = still ? angle : angle + (1 - fading) * 0.3;
  });

  return (
    <>
      <group
        ref={ring}
        rotation={[1.2, 0, 0]}
        visible={false}
      >
        <mesh scale={[2.55, 2.55, 1]}>
          <planeGeometry args={[2, 2]} />
          <ArenaMagicLight kind="halo" aura={color} core={core} />
        </mesh>
        <mesh position={[0, 0, 0.03]}>
          <torusGeometry args={[1.45, 0.050, 8, 36, Math.PI * 1.55]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, 0.06]} rotation={[0, 0, 1.9]}>
          <torusGeometry args={[1.75, 0.026, 6, 36, Math.PI * 1.2]} />
          <meshBasicMaterial color={core} toneMapped={false} />
        </mesh>
      </group>
      <group ref={trail} rotation={[0, 0, angle]} visible={false}>
        <mesh>
          <planeGeometry args={[2, 2]} />
          <ArenaMagicLight kind="trail" aura={color} core={core} />
        </mesh>
      </group>
      <group ref={bolt} visible={false}>
        <mesh position={[0, 0, -0.12]} scale={gold ? [1.88, 1.88, 1] : [2.25, 1.05, 1]}>
          <planeGeometry args={[2, 2]} />
          <ArenaMagicLight kind="halo" aura={color} core={core} />
        </mesh>
        <mesh scale={gold ? [0.92, 0.95, 0.45] : [1.42, 0.35, 0.43]}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
        <mesh position={[0.08, 0.04, 0.24]} scale={gold ? [0.80, 0.82, 0.36] : [1.25, 0.23, 0.32]}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshBasicMaterial color={core} toneMapped={false} />
        </mesh>
        {gold ? (
          <group position={[0, -0.04, 0.6]}>
            <mesh position={[0.04, -0.22, 0]} scale={[0.39, 0.32, 0.13]}>
              <sphereGeometry args={[1, 16, 10]} />
              <meshBasicMaterial color="#BE6100" toneMapped={false} />
            </mesh>
            {PAW_TOES.map(([x, y, sx, sy]) => (
              <mesh key={x} position={[x, y, 0]} scale={[sx, sy, 0.09]} rotation={[0, 0, -x * 0.72]}>
                <sphereGeometry args={[1, 12, 8]} />
                <meshBasicMaterial color="#BE6100" toneMapped={false} />
              </mesh>
            ))}
          </group>
        ) : (
          <mesh position={[0.42, 0, 0.56]} scale={[0.71, 0.1, 0.16]}>
            <sphereGeometry args={[1, 16, 8]} />
            <meshBasicMaterial color="#F4FFD2" />
          </mesh>
        )}
      </group>
      <group ref={burst} visible={false}>
        <mesh scale={[2, 2, 1]}>
          <planeGeometry args={[2, 2]} />
          <ArenaMagicLight kind="burst" aura={color} core={core} />
        </mesh>
        {SPARKS.map((ray, index) => (
          <mesh
            key={ray}
            position={[Math.cos(ray) * (1.02 + 0.10 * index), Math.sin(ray) * (1.02 + 0.10 * index), 0.1]}
            rotation={[0, 0, ray - Math.PI / 2]}
            scale={[0.83, index % 2 ? 1.05 : 2.0, 0.9]}
          >
            <octahedronGeometry args={[0.094, 0]} />
            <meshBasicMaterial color={index % 2 ? color : core} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </>
  );
}

function ModelsReady({ onAvailability }: { onAvailability: (ready: boolean) => void }) {
  useEffect(() => {
    onAvailability(true);
  }, [onAvailability]);
  return null;
}

class ModelBoundary extends Component<{
  children: React.ReactNode;
  onAvailability: (ready: boolean) => void;
}, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onAvailability(false);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function ArenaCombatModels({
  viewportHeight,
  fighters,
  idleBob,
  cast,
  onAvailability,
}: ArenaCombatModelsProps) {
  return (
    <View
      testID="arena-3d"
      pointerEvents="none"
      // Keep the canvas stable while the question panel opens and closes.
      style={[StyleSheet.absoluteFill, { bottom: undefined, height: viewportHeight }]}
      importantForAccessibility="no-hide-descendants"
    >
      <ModelBoundary onAvailability={onAvailability}>
        <Canvas
          orthographic
          camera={{ position: [0, 0, 900], near: 1, far: 1800, zoom: 1 }}
          gl={{ alpha: true, antialias: true }}
        >
          <Suspense fallback={null}>
            {fighters.map((pose) => (
              <Fighter key={pose.player ? 'player' : 'bot'} pose={pose} idleBob={idleBob} />
            ))}
            {cast && <Spell cast={cast} />}
            <ModelsReady onAvailability={onAvailability} />
          </Suspense>
        </Canvas>
      </ModelBoundary>
    </View>
  );
}
