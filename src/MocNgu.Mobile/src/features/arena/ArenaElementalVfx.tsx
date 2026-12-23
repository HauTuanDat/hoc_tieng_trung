import React from 'react';
import Svg, { Circle, G, Line, Path, Polygon } from 'react-native-svg';

export interface ArenaElementalVfxProps {
  petId: string;
  isUltimate: boolean;
  color: string;
}

export function ArenaImpactBloom({ color, isUltimate }: { color: string; isUltimate: boolean }) {
  const size = isUltimate ? 150 : 110;
  const rays = isUltimate ? 12 : 8;
  return (
    <Svg width={size} height={size} viewBox="0 0 110 110" fill="none">
      <Circle cx={55} cy={55} r={43} stroke={color} strokeWidth={isUltimate ? 4 : 2} opacity={0.65} />
      <Circle cx={55} cy={55} r={34} stroke="#FFF9DF" strokeWidth={1.5} opacity={0.92} />
      <Circle cx={55} cy={55} r={38} stroke={color} strokeWidth={1} strokeDasharray="4 5" opacity={0.7} />
      {Array.from({ length: rays }, (_, ray) => (
        <G key={ray} rotation={21 + (360 * ray) / rays} origin="55,55">
          <Path d={ray % 2 === 0 ? 'M55 5L58 16L55 21L52 16Z' : 'M55 3L57 11L55 15L53 11Z'}
            fill={ray % 2 === 0 ? '#FFFBEF' : color} />
          <Circle cx={ray % 2 === 0 ? 61 : 48} cy={22} r={1.7} fill={color} />
        </G>
      ))}
    </Svg>
  );
}

/**
 * Distinct elemental strike & ultimate vector bursts rendered over the target slot.
 */
export function ArenaElementalVfx({
  petId,
  isUltimate,
  color,
}: ArenaElementalVfxProps) {
  const size = isUltimate ? 104 : 78;

  switch (petId) {
    case 'Bong':
      return (
        <Svg width={size} height={size} viewBox="0 0 80 80" fill="none">
          <Circle cx={40} cy={40} r={32} fill={color} opacity={isUltimate ? 0.24 : 0.14} />
          <Polygon
            points="40,8 46,28 67,28 50,40 56,60 40,48 24,60 30,40 13,28 34,28"
            fill="#FACC15"
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Circle cx={18} cy={18} r={4} fill="#FEF08A" />
          <Circle cx={63} cy={20} r={3.5} fill="#FEF08A" />
          <Circle cx={60} cy={62} r={4} fill="#FDE047" />
        </Svg>
      );

    case 'WaterDragon':
      return (
        <Svg width={size} height={size} viewBox="0 0 80 80" fill="none">
          <Circle cx={40} cy={40} r={30} fill="#38BDF8" opacity={isUltimate ? 0.26 : 0.16} />
          <Path
            d="M14 44C24 24 44 18 62 32C48 28 32 34 26 50"
            stroke="#0284C7"
            strokeWidth={6}
            strokeLinecap="round"
          />
          <Path
            d="M18 54C30 34 50 32 66 44C52 40 38 46 32 60"
            stroke="#BAE6FD"
            strokeWidth={4.5}
            strokeLinecap="round"
          />
          <Circle cx={58} cy={22} r={4} fill="#E0F2FE" />
          <Circle cx={22} cy={26} r={3} fill="#BAE6FD" />
        </Svg>
      );

    case 'IceWolf':
      return (
        <Svg width={size} height={size} viewBox="0 0 80 80" fill="none">
          <Circle cx={40} cy={40} r={31} fill="#38BDF8" opacity={isUltimate ? 0.26 : 0.15} />
          <G stroke="#E0F2FE" strokeWidth={3.8} strokeLinecap="round">
            <Line x1={40} y1={10} x2={40} y2={70} />
            <Line x1={14} y1={25} x2={66} y2={55} />
            <Line x1={14} y1={55} x2={66} y2={25} />
          </G>
          <Polygon
            points="40,22 55,40 40,58 25,40"
            fill="#BAE6FD"
            stroke="#0284C7"
            strokeWidth={2}
          />
        </Svg>
      );

    case 'ForestStag':
      return (
        <Svg width={size} height={size} viewBox="0 0 80 80" fill="none">
          <Circle cx={40} cy={40} r={32} fill="#22C55E" opacity={isUltimate ? 0.24 : 0.14} />
          <Path
            d="M18 54C18 32 36 18 58 18C56 42 40 58 18 54Z"
            fill="#4ADE80"
            stroke="#15803D"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Path
            d="M28 50L52 24"
            stroke="#DCFCE7"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Circle cx={22} cy={22} r={4} fill="#BBF7D0" />
          <Circle cx={60} cy={56} r={4.5} fill="#86EFAC" />
        </Svg>
      );

    case 'GoldPhoenix':
      return (
        <Svg width={size} height={size} viewBox="0 0 80 80" fill="none">
          <Circle cx={40} cy={40} r={32} fill="#FACC15" opacity={isUltimate ? 0.28 : 0.16} />
          <Path
            d="M40 8L46 32L70 40L46 48L40 72L34 48L10 40L34 32Z"
            fill="#FEF08A"
            stroke="#CA8A04"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Circle cx={40} cy={40} r={8} fill="#FFFFFF" />
        </Svg>
      );

    case 'ShadowCat':
      return (
        <Svg width={size} height={size} viewBox="0 0 80 80" fill="none">
          <Circle cx={40} cy={40} r={30} fill="#7C3AED" opacity={isUltimate ? 0.26 : 0.15} />
          <Path
            d="M22 18C44 22 58 38 56 62C46 46 32 34 16 28Z"
            fill="#A78BFA"
            stroke="#4C1D95"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Path
            d="M16 40C34 42 48 52 50 66"
            stroke="#DDD6FE"
            strokeWidth={4}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'FireFox':
    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 80 80" fill="none">
          <Circle cx={40} cy={40} r={30} fill="#EF4444" opacity={isUltimate ? 0.28 : 0.16} />
          <Path
            d="M18 22L56 60M28 14L66 52M12 34L50 70"
            stroke="#FB923C"
            strokeWidth={6}
            strokeLinecap="round"
          />
          <Path
            d="M20 24L54 58M30 16L64 50"
            stroke="#FEF08A"
            strokeWidth={2.8}
            strokeLinecap="round"
          />
        </Svg>
      );
  }
}
