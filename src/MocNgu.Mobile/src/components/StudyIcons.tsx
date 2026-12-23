import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

export function Gamepad({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 0.75} viewBox="0 0 48 36">
      <Path
        d="M3 24C5 9 8 2 15 2C20 2 19 5 24 5S28 2 33 2C40 2 43 9 45 24C47 35 38 37 33 29L30 25H18L15 29C10 37 1 35 3 24Z"
        fill="#FFDB12"
        stroke="#FFF8C4"
        strokeWidth={2}
      />
      <Path
        d="M11 15H19M15 11V19"
        stroke="#C63A00"
        strokeLinecap="round"
        strokeWidth={3.8}
      />
      <Path
        d="M8 11Q11 1 19 6M29 6Q37 1 40 11"
        stroke="#FFF688"
        strokeWidth={2}
        fill="none"
      />
      {[
        [33, 10],
        [37, 14],
        [33, 18],
        [29, 14],
      ].map(([cx, cy]) => (
        <Circle key={cx + '-' + cy} cx={cx} cy={cy} r={1.9} fill="#DE3A00" />
      ))}
    </Svg>
  );
}

export function Cap({ color, size = 33 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size * 0.83} viewBox="0 0 36 30">
      <Path
        fill={color}
        d="M1 10Q0 9 2 8L17 1Q18 0 20 1L35 8Q36 9 35 10L19 17Q18 17.6 17 17ZM7 14L18 19L29 14V23Q18 31 7 23ZM32 13L34 12V21L35 25H31L32 21Z"
      />
    </Svg>
  );
}
